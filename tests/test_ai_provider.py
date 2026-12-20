"""Unit tests for AI providers (OpenRouterProvider and MockAIProvider)."""

import json
from typing import Any
import unittest
import httpx

from masar.domain.exceptions.ai import (
    AIAuthenticationError,
    AIConfigurationError,
    AIProviderError,
    AIRateLimitError,
    AITimeoutError,
)
from masar.domain.models.ai import AIResponse, ChatMessage
from masar.infrastructure.ai.mock_provider import MockAIProvider
from masar.infrastructure.ai.openrouter_provider import OpenRouterProvider


class TestMockAIProvider(unittest.TestCase):
    """Test suite for MockAIProvider behavior."""

    def test_default_response_and_model(self) -> None:
        provider = MockAIProvider(default_response="Default answer", default_model="mock-v1")
        resp = provider.complete("Test prompt")
        self.assertEqual(resp.content, "Default answer")
        self.assertEqual(resp.model, "mock-v1")
        self.assertEqual(resp.usage.total_tokens, 20)

    def test_response_queue_fifo(self) -> None:
        provider = MockAIProvider()
        provider.enqueue_response("First queued response", model="model-a")
        provider.enqueue_response("Second queued response", model="model-b")

        r1 = provider.complete("Query 1")
        r2 = provider.complete("Query 2")
        r3 = provider.complete("Query 3")  # falls back to default

        self.assertEqual(r1.content, "First queued response")
        self.assertEqual(r1.model, "model-a")
        self.assertEqual(r2.content, "Second queued response")
        self.assertEqual(r2.model, "model-b")
        self.assertEqual(r3.content, "Mocked AI completion response")

    def test_set_error_and_reset(self) -> None:
        provider = MockAIProvider()
        provider.set_error(AITimeoutError("Simulated timeout"))

        with self.assertRaises(AITimeoutError):
            provider.complete("Should fail")

        provider.reset()
        self.assertEqual(len(provider.recorded_calls), 0)
        resp = provider.complete("Should succeed now")
        self.assertEqual(resp.content, "Mocked AI completion response")

    def test_recorded_calls(self) -> None:
        provider = MockAIProvider()
        provider.complete("Prompt 1", system_prompt="Sys 1", temperature=0.2)
        provider.chat(
            messages=[ChatMessage(role="user", content="Chat 1")],
            temperature=0.8,
            max_tokens=100,
        )

        self.assertEqual(len(provider.recorded_calls), 2)
        self.assertEqual(provider.recorded_calls[0]["type"], "complete")
        self.assertEqual(provider.recorded_calls[0]["prompt"], "Prompt 1")
        self.assertEqual(provider.recorded_calls[1]["type"], "chat")
        self.assertEqual(provider.recorded_calls[1]["max_tokens"], 100)


class TestOpenRouterProvider(unittest.TestCase):
    """Test suite for OpenRouterProvider with mocked HTTP transport."""

    def _create_mock_client(self, handler: Any) -> httpx.Client:
        transport = httpx.MockTransport(handler)
        return httpx.Client(transport=transport)

    def test_missing_api_key_raises_configuration_error(self) -> None:
        provider = OpenRouterProvider(api_key="")
        with self.assertRaises(AIConfigurationError):
            provider.complete("Test prompt")

        with self.assertRaises(AIConfigurationError):
            provider.chat(messages=[ChatMessage(role="user", content="Test")])

    def test_complete_success(self) -> None:
        captured_request: dict[str, Any] = {}

        def handler(request: httpx.Request) -> httpx.Response:
            captured_request["url"] = str(request.url)
            captured_request["headers"] = dict(request.headers)
            captured_request["body"] = json.loads(request.content.decode("utf-8"))
            return httpx.Response(
                status_code=200,
                json={
                    "id": "gen-test-123",
                    "model": "nvidia/nemotron-3-ultra-550b-a55b:free",
                    "choices": [
                        {
                            "index": 0,
                            "message": {
                                "role": "assistant",
                                "content": "Asyncio enables concurrent Python code.",
                            },
                            "finish_reason": "stop",
                        }
                    ],
                    "usage": {
                        "prompt_tokens": 15,
                        "completion_tokens": 25,
                        "total_tokens": 40,
                    },
                },
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-openrouter-key",
            default_model="nvidia/nemotron-3-ultra-550b-a55b:free",
            http_client=client,
        )

        resp = provider.complete(
            "Explain asyncio",
            system_prompt="Be concise",
            temperature=0.4,
            max_tokens=120,
        )

        self.assertIsInstance(resp, AIResponse)
        self.assertEqual(resp.content, "Asyncio enables concurrent Python code.")
        self.assertEqual(resp.model, "nvidia/nemotron-3-ultra-550b-a55b:free")
        self.assertEqual(resp.usage.total_tokens, 40)
        self.assertEqual(resp.finish_reason, "stop")

        # Verify request structure
        self.assertEqual(captured_request["url"], "https://openrouter.ai/api/v1/chat/completions")
        self.assertEqual(captured_request["headers"]["authorization"], "Bearer test-openrouter-key")
        body = captured_request["body"]
        self.assertEqual(body["model"], "nvidia/nemotron-3-ultra-550b-a55b:free")
        self.assertEqual(body["temperature"], 0.4)
        self.assertEqual(body["max_tokens"], 120)
        self.assertEqual(len(body["messages"]), 2)
        self.assertEqual(body["messages"][0]["role"], "system")
        self.assertEqual(body["messages"][0]["content"], "Be concise")
        self.assertEqual(body["messages"][1]["role"], "user")
        self.assertEqual(body["messages"][1]["content"], "Explain asyncio")
        self.assertEqual(body["reasoning"], {"enabled": False})

    def test_chat_success(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                status_code=200,
                json={
                    "choices": [
                        {
                            "message": {
                                "role": "assistant",
                                "content": "FastAPI is built on Starlette and Pydantic.",
                            },
                            "finish_reason": "stop",
                        }
                    ],
                    "usage": {"prompt_tokens": 10, "completion_tokens": 20, "total_tokens": 30},
                },
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(api_key="test-key", http_client=client)

        messages = [
            ChatMessage(role="user", content="What powers FastAPI?"),
        ]
        resp = provider.chat(messages=messages)
        self.assertEqual(resp.content, "FastAPI is built on Starlette and Pydantic.")

    def test_authentication_error_401(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                status_code=401,
                json={"error": {"message": "Invalid API key provided"}},
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(api_key="invalid-key", http_client=client)

        with self.assertRaises(AIAuthenticationError) as ctx:
            provider.complete("Test")
        self.assertIn("Invalid API key provided", str(ctx.exception))

    def test_authentication_error_403(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(status_code=403, text="Forbidden access")

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(api_key="forbidden-key", http_client=client)

        with self.assertRaises(AIAuthenticationError):
            provider.complete("Test")

    def test_rate_limit_error_429(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                status_code=429,
                json={"error": {"message": "Free tier quota exhausted for this model"}},
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(api_key="test-key", http_client=client)

        with self.assertRaises(AIRateLimitError) as ctx:
            provider.complete("Test")
        self.assertIn("quota exhausted", str(ctx.exception))

    def test_timeout_error(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            raise httpx.ReadTimeout("Request timed out after 30s")

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(api_key="test-key", http_client=client)

        with self.assertRaises(AITimeoutError):
            provider.complete("Test")

    def test_server_error_500(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                status_code=500,
                json={"error": {"message": "Internal upstream AI provider failure"}},
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(api_key="test-key", http_client=client)

        with self.assertRaises(AIProviderError):
            provider.complete("Test")

    def test_malformed_response_json(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(status_code=200, json={"choices": []})

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(api_key="test-key", http_client=client)

        with self.assertRaises(AIProviderError):
            provider.complete("Test")

    def test_network_connection_error(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            raise httpx.ConnectError("Failed to resolve host")

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            http_client=client,
            retry_delay_seconds=0.0,
        )

        with self.assertRaises(AIProviderError):
            provider.complete("Test")

    def test_transient_503_retries_and_succeeds(self) -> None:
        call_count = 0

        def handler(request: httpx.Request) -> httpx.Response:
            nonlocal call_count
            call_count += 1
            if call_count == 1:
                return httpx.Response(status_code=503, text="Upstream temporarily unavailable")
            return httpx.Response(
                status_code=200,
                json={
                    "choices": [
                        {
                            "message": {"role": "assistant", "content": "Recovered reply."},
                            "finish_reason": "stop",
                        }
                    ]
                },
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            http_client=client,
            max_retries=1,
            retry_delay_seconds=0.0,
        )
        resp = provider.complete("Retry test")
        self.assertEqual(call_count, 2)
        self.assertEqual(resp.content, "Recovered reply.")

    def test_transient_timeout_retries_and_succeeds(self) -> None:
        call_count = 0

        def handler(request: httpx.Request) -> httpx.Response:
            nonlocal call_count
            call_count += 1
            if call_count == 1:
                raise httpx.ReadTimeout("Transient timeout")
            return httpx.Response(
                status_code=200,
                json={
                    "choices": [
                        {
                            "message": {"role": "assistant", "content": "Completed after retry."},
                            "finish_reason": "stop",
                        }
                    ]
                },
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            http_client=client,
            max_retries=1,
            retry_delay_seconds=0.0,
        )
        resp = provider.complete("Timeout retry test")
        self.assertEqual(call_count, 2)
        self.assertEqual(resp.content, "Completed after retry.")

    def test_embedded_200_error_payload_raises_rate_limit_or_provider_error(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                status_code=200,
                json={"error": {"code": 429, "message": "Provider overloaded"}},
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            http_client=client,
            retry_delay_seconds=0.0,
        )
        with self.assertRaises(AIRateLimitError):
            provider.complete("Test embedded error")

    def test_empty_or_null_content_raises_provider_error(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                status_code=200,
                json={
                    "choices": [
                        {
                            "message": {"role": "assistant", "content": None},
                            "finish_reason": "length",
                        }
                    ]
                },
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            http_client=client,
            retry_delay_seconds=0.0,
        )
        with self.assertRaises(AIProviderError):
            provider.complete("Empty content check")

    def test_structured_list_content_is_extracted(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                status_code=200,
                json={
                    "choices": [
                        {
                            "message": {
                                "role": "assistant",
                                "content": [
                                    {"type": "text", "text": "Part 1. "},
                                    {"type": "text", "text": "Part 2."},
                                ],
                            },
                            "finish_reason": "stop",
                        }
                    ]
                },
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(api_key="test-key", http_client=client)
        resp = provider.complete("Structured parts check")
        self.assertEqual(resp.content, "Part 1. Part 2.")

    def test_keepalive_whitespace_stream_enforces_wall_clock_deadline(self) -> None:
        import time

        class _SlowKeepaliveStream(httpx.SyncByteStream):
            def __iter__(self):  # type: ignore[no-untyped-def]
                for _ in range(10):
                    time.sleep(0.05)
                    yield b"   \n"

        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(status_code=200, stream=_SlowKeepaliveStream())

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            http_client=client,
            timeout_seconds=0.12,
            max_retries=0,
        )
        t0 = time.monotonic()
        with self.assertRaises(AITimeoutError):
            provider.complete("Slow drip hang test")
        elapsed = time.monotonic() - t0
        self.assertLess(elapsed, 1.0)

    def test_persistent_503_and_429_fail_over_to_fallback_models(self) -> None:
        models_tried: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            models_tried.append(body["model"])
            if body["model"] == "nvidia/nemotron-3-ultra-550b-a55b:free":
                return httpx.Response(
                    status_code=503,
                    headers={"Retry-After": "1"},
                    json={
                        "error": {
                            "message": "Provider returned error",
                            "code": 503,
                            "metadata": {"provider_name": "Nvidia", "retry_after_seconds": 1},
                        }
                    },
                )
            if body["model"] == "nvidia/nemotron-3.5-lightning:free":
                return httpx.Response(
                    status_code=429,
                    json={"error": {"message": "Rate limit exceeded"}},
                )
            return httpx.Response(
                status_code=200,
                json={
                    "model": "openrouter/free",
                    "choices": [
                        {
                            "message": {"role": "assistant", "content": "Recovered via fallback."},
                            "finish_reason": "stop",
                        }
                    ],
                },
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            default_model="nvidia/nemotron-3-ultra-550b-a55b:free",
            fallback_models=("nvidia/nemotron-3.5-lightning:free", "openrouter/free"),
            http_client=client,
            max_retries=1,
            retry_delay_seconds=0.0,
        )
        resp = provider.complete("Resilient request")
        self.assertEqual(resp.content, "Recovered via fallback.")
        self.assertEqual(resp.model, "openrouter/free")
        self.assertEqual(
            models_tried,
            [
                "nvidia/nemotron-3-ultra-550b-a55b:free",
                "nvidia/nemotron-3-ultra-550b-a55b:free",
                "nvidia/nemotron-3.5-lightning:free",
                "openrouter/free",
            ],
        )

    def test_401_auth_error_does_not_try_fallback_models(self) -> None:
        models_tried: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            models_tried.append(body["model"])
            return httpx.Response(status_code=401, json={"error": {"message": "Invalid API key"}})

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="bad-key",
            default_model="nvidia/nemotron-3-ultra-550b-a55b:free",
            fallback_models=("nvidia/nemotron-3.5-lightning:free",),
            http_client=client,
            retry_delay_seconds=0.0,
        )
        with self.assertRaises(AIAuthenticationError):
            provider.complete("Auth failure test")
        self.assertEqual(models_tried, ["nvidia/nemotron-3-ultra-550b-a55b:free"])

    def test_timeout_fails_over_immediately_when_fallback_exists(self) -> None:
        models_tried: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            models_tried.append(body["model"])
            if body["model"] == "slow-primary:free":
                raise httpx.ReadTimeout("Primary timed out")
            return httpx.Response(
                status_code=200,
                json={
                    "model": body["model"],
                    "choices": [
                        {
                            "message": {"role": "assistant", "content": "Fast fallback response."},
                            "finish_reason": "stop",
                        }
                    ],
                },
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            default_model="slow-primary:free",
            fallback_models=("fast-fallback:free",),
            http_client=client,
            max_retries=2,
            retry_delay_seconds=0.0,
        )
        resp = provider.complete("Timeout failover test")
        self.assertEqual(resp.content, "Fast fallback response.")
        self.assertEqual(models_tried, ["slow-primary:free", "fast-fallback:free"])

    def test_provider_400_degraded_function_fails_over_to_fallback_models(self) -> None:
        models_tried: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            models_tried.append(body["model"])
            if body["model"] == "nvidia/nemotron-3-ultra-550b-a55b:free":
                return httpx.Response(
                    status_code=400,
                    json={
                        "error": {
                            "message": "Provider returned error",
                            "code": 400,
                            "metadata": {
                                "raw": '{"status":400,"title":"Bad Request","detail":"Function id \'948fe171\': DEGRADED function cannot be invoked"}',
                                "provider_name": "Nvidia",
                                "is_byok": False,
                            },
                        }
                    },
                )
            return httpx.Response(
                status_code=200,
                json={
                    "model": body["model"],
                    "choices": [
                        {
                            "message": {"role": "assistant", "content": "Recovered from degraded Nvidia node."},
                            "finish_reason": "stop",
                        }
                    ],
                },
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            default_model="nvidia/nemotron-3-ultra-550b-a55b:free",
            fallback_models=("nvidia/nemotron-3.5-lightning:free", "openrouter/free"),
            http_client=client,
            max_retries=1,
            retry_delay_seconds=0.0,
        )
        resp = provider.complete("Degraded upstream test")
        self.assertEqual(resp.content, "Recovered from degraded Nvidia node.")
        self.assertEqual(
            models_tried,
            [
                "nvidia/nemotron-3-ultra-550b-a55b:free",
                "nvidia/nemotron-3.5-lightning:free",
            ],
        )

    def test_non_provider_400_bad_request_does_not_try_fallback_models(self) -> None:
        models_tried: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content.decode("utf-8"))
            models_tried.append(body["model"])
            return httpx.Response(
                status_code=400,
                json={"error": {"message": "Invalid temperature parameter"}},
            )

        client = self._create_mock_client(handler)
        provider = OpenRouterProvider(
            api_key="test-key",
            default_model="primary:free",
            fallback_models=("fallback:free",),
            http_client=client,
            retry_delay_seconds=0.0,
        )
        with self.assertRaises(AIProviderError):
            provider.complete("Invalid payload test")
        self.assertEqual(models_tried, ["primary:free"])


if __name__ == "__main__":
    unittest.main()
