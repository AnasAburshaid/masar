"""OpenRouter / OpenAI-compatible LLM provider integration."""

import json
import time
from typing import Any, Optional
import httpx

from masar.application.interfaces.ai.ai_provider import AIProvider
from masar.domain.exceptions.ai import (
    AIAuthenticationError,
    AIConfigurationError,
    AIProviderError,
    AIRateLimitError,
    AITimeoutError,
)
from masar.domain.models.ai import AIResponse, AIUsage, ChatMessage


class OpenRouterProvider(AIProvider):
    """Integrates with OpenRouter or OpenAI-compatible REST completion endpoints."""

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = "https://openrouter.ai/api/v1",
        default_model: str = "nvidia/nemotron-3-ultra-550b-a55b:free",
        timeout_seconds: float = 30.0,
        default_temperature: float = 0.7,
        default_max_tokens: Optional[int] = None,
        http_client: Optional[httpx.Client] = None,
        max_retries: int = 1,
        retry_delay_seconds: float = 0.4,
        reasoning_enabled: bool = False,
    ) -> None:
        self._api_key = api_key.strip() if api_key else ""
        self._base_url = base_url.rstrip("/")
        self._default_model = default_model
        self._timeout_seconds = timeout_seconds
        self._default_temperature = default_temperature
        self._default_max_tokens = default_max_tokens
        self._client = http_client
        self._max_retries = max(0, max_retries)
        self._retry_delay_seconds = max(0.0, retry_delay_seconds)
        self._reasoning_enabled = reasoning_enabled

    def _ensure_api_key(self) -> None:
        if not self._api_key:
            raise AIConfigurationError(
                "AI API key is missing. Set OPENROUTER_API_KEY in your environment or .env file."
            )

    def _get_client(self) -> httpx.Client:
        if self._client is not None:
            return self._client
        return httpx.Client(
            timeout=httpx.Timeout(
                connect=min(10.0, self._timeout_seconds),
                read=self._timeout_seconds,
                write=min(15.0, self._timeout_seconds),
                pool=10.0,
            )
        )

    @staticmethod
    def _extract_content_text(message: dict[str, Any]) -> str:
        """Extract non-empty assistant text content from an OpenRouter message object."""
        raw_content = message.get("content")
        if isinstance(raw_content, list):
            parts: list[str] = []
            for item in raw_content:
                if isinstance(item, dict) and isinstance(item.get("text"), str):
                    parts.append(item["text"])
                elif isinstance(item, str):
                    parts.append(item)
            return "".join(parts).strip()
        if raw_content is None:
            return ""
        return str(raw_content).strip()

    @staticmethod
    def _extract_provider_error(data: Any) -> Optional[tuple[Optional[int], str]]:
        """Extract error code and message when OpenRouter embeds an error object in JSON."""
        if not isinstance(data, dict) or "error" not in data or not data["error"]:
            return None
        err = data["error"]
        if isinstance(err, dict):
            code = err.get("code")
            parsed_code = int(code) if isinstance(code, int) else None
            msg = str(err.get("message") or err)
            return parsed_code, msg
        return None, str(err)

    def complete(
        self,
        prompt: str,
        *,
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
    ) -> AIResponse:
        """Execute a text completion formatted as a chat request."""
        messages: list[ChatMessage] = []
        if system_prompt:
            messages.append(ChatMessage(role="system", content=system_prompt))
        messages.append(ChatMessage(role="user", content=prompt))

        return self.chat(
            messages,
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
        )

    def chat(
        self,
        messages: list[ChatMessage],
        *,
        model: Optional[str] = None,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
    ) -> AIResponse:
        """Send chat messages to the OpenRouter /chat/completions endpoint."""
        self._ensure_api_key()

        selected_model = model or self._default_model
        selected_temp = temperature if temperature is not None else self._default_temperature
        selected_max_tokens = max_tokens if max_tokens is not None else self._default_max_tokens

        payload: dict[str, Any] = {
            "model": selected_model,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
            "temperature": selected_temp,
            "reasoning": {"enabled": bool(self._reasoning_enabled)},
        }
        if selected_max_tokens is not None:
            payload["max_tokens"] = selected_max_tokens

        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/AnasAburshaid/masar",
            "X-Title": "Masar Learning Tracker",
        }

        endpoint = f"{self._base_url}/chat/completions"

        # Determine whether client is externally owned or locally instantiated
        external_client = self._client is not None
        attempts = self._max_retries + 1

        for attempt in range(attempts):
            client = self._get_client()
            deadline = time.monotonic() + self._timeout_seconds
            status_code = 500
            raw_body = b""
            try:
                # Stream chunks under a strict monotonic wall-clock deadline so OpenRouter
                # keepalive whitespace drips cannot bypass httpx per-packet read timeouts.
                with client.stream("POST", endpoint, json=payload, headers=headers) as response:
                    status_code = response.status_code
                    chunks: list[bytes] = []
                    for chunk in response.iter_bytes():
                        if chunk:
                            chunks.append(chunk)
                        if time.monotonic() > deadline:
                            raise AITimeoutError(
                                f"AI request exceeded wall-clock deadline of {self._timeout_seconds}s"
                            )
                    raw_body = b"".join(chunks)
            except (httpx.TimeoutException, AITimeoutError) as exc:
                if attempt < self._max_retries:
                    if self._retry_delay_seconds > 0:
                        time.sleep(self._retry_delay_seconds)
                    continue
                if isinstance(exc, AITimeoutError):
                    raise
                raise AITimeoutError(
                    f"AI request timed out after {self._timeout_seconds}s: {exc}"
                ) from exc
            except httpx.RequestError as exc:
                if attempt < self._max_retries:
                    if self._retry_delay_seconds > 0:
                        time.sleep(self._retry_delay_seconds)
                    continue
                raise AIProviderError(f"Network error communicating with AI provider: {exc}") from exc
            finally:
                if not external_client:
                    client.close()

            response_text = raw_body.decode("utf-8", errors="replace")

            # Retry transient upstream gateway errors before surfacing
            if status_code in (502, 503, 504) and attempt < self._max_retries:
                if self._retry_delay_seconds > 0:
                    time.sleep(self._retry_delay_seconds)
                continue

            if status_code in (401, 403):
                raise AIAuthenticationError(
                    f"AI authentication failed (HTTP {status_code}): {response_text}"
                )
            if status_code == 429:
                raise AIRateLimitError(
                    f"AI rate limit or credit quota exceeded (HTTP 429): {response_text}"
                )
            if status_code >= 400:
                raise AIProviderError(
                    f"AI provider returned error (HTTP {status_code}): {response_text}"
                )

            try:
                data = json.loads(response_text)
                embedded_err = self._extract_provider_error(data)
                if embedded_err is not None:
                    err_code, err_msg = embedded_err
                    if err_code == 429:
                        raise AIRateLimitError(
                            f"AI rate limit or credit quota exceeded: {err_msg}"
                        )
                    if err_code in (502, 503, 504) and attempt < self._max_retries:
                        if self._retry_delay_seconds > 0:
                            time.sleep(self._retry_delay_seconds)
                        continue
                    raise AIProviderError(f"AI provider returned error: {err_msg}")

                choice = data["choices"][0]
                message = choice["message"]
                content = self._extract_content_text(message)
                if not content:
                    if attempt < self._max_retries:
                        if self._retry_delay_seconds > 0:
                            time.sleep(self._retry_delay_seconds)
                        continue
                    raise AIProviderError(
                        "AI provider returned an empty response. Please try sending your message again."
                    )

                response_model = data.get("model", selected_model)
                finish_reason = choice.get("finish_reason")

                usage: Optional[AIUsage] = None
                if "usage" in data and isinstance(data["usage"], dict):
                    raw_usage = data["usage"]
                    usage = AIUsage(
                        prompt_tokens=raw_usage.get("prompt_tokens", 0),
                        completion_tokens=raw_usage.get("completion_tokens", 0),
                        total_tokens=raw_usage.get("total_tokens", 0),
                    )

                return AIResponse(
                    content=content,
                    model=response_model,
                    usage=usage,
                    finish_reason=finish_reason,
                )
            except (KeyError, IndexError, json.JSONDecodeError, TypeError) as exc:
                raise AIProviderError(
                    f"Failed to parse AI provider response payload: {exc}"
                ) from exc

        raise AIProviderError("AI provider failed to return a valid response.")
