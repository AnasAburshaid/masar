"""Shared structured-output parsing, text fitting, and insufficient-context helpers."""

import json
import re
from typing import Any

from pydantic import ValidationError

from masar.application.schemas.assessment import (
    GeneratedAssessmentSchema,
    InsufficientContextAssessmentSchema,
)
from masar.domain.exceptions.assessment import (
    InsufficientTopicContextError,
    InvalidAssessmentDataError,
)
from masar.domain.models.assessment import Assessment, AssessmentQuestion
from masar.domain.models.note import Note
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic

JSON_CODE_BLOCK_RE = re.compile(
    r"```(?:json)?\s*(.*?)\s*```",
    re.DOTALL | re.IGNORECASE,
)
PLACEHOLDER_TITLE_RE = re.compile(
    r"(?:tbd|todo|placeholder|untitled|none|n/a|na|misc|stuff|notes|review|summary|"
    r"practice|topic|section|chapter|lesson|module|part|week|day|unit|item)"
    r"(?:\s*#?\s*\d+)?",
    re.IGNORECASE,
)
DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE = (
    "Please provide a clearer topic description or add study notes explaining what this topic covers "
    "before generating learning material."
)


def fit_generated_text(raw: Any, max_len: int) -> Any:
    """Trim oversized AI text cleanly at sentence/word boundaries within schema bounds."""
    if not isinstance(raw, str):
        return raw
    text = raw.strip()
    if len(text) <= max_len:
        return text
    cutoff = max(1, max_len - 1)
    truncated = text[:cutoff].rstrip()
    last_period = truncated.rfind(". ")
    if last_period > max_len // 2:
        return truncated[: last_period + 1].rstrip()
    if " " in truncated and len(truncated) > max_len // 2:
        truncated = truncated.rsplit(" ", 1)[0].rstrip()
    return f"{truncated}…"


def is_placeholder_title(title: str) -> bool:
    """Return True if a title is empty, numeric, or a generic placeholder label."""
    normalized = " ".join(title.strip().split())
    alnum_chars = [ch for ch in normalized if ch.isalnum()]
    return (
        len(alnum_chars) < 2
        or normalized.isdigit()
        or bool(PLACEHOLDER_TITLE_RE.fullmatch(normalized))
    )


def ensure_sufficient_topic_context(*, topic: Topic, notes: list[Note]) -> None:
    """Reject clearly non-descriptive placeholder topics when no study notes exist."""
    if any(note.content.strip() for note in notes):
        return
    if is_placeholder_title(topic.title):
        raise InsufficientTopicContextError(
            f"Topic '{topic.title}' does not contain enough context to determine what concepts to cover. "
            f"{DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE}"
        )


def ensure_sufficient_section_context(
    *,
    section: Section,
    topics_with_notes: list[tuple[Topic, list[Note]]],
) -> None:
    """Reject sections that lack descriptive topics and study notes."""
    if not topics_with_notes:
        raise InsufficientTopicContextError(
            f"Section '{section.title}' has no topics to generate revision material from. "
            f"{DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE}"
        )
    has_any_notes = any(
        any(n.content.strip() for n in notes) for _, notes in topics_with_notes
    )
    has_descriptive_topic = any(
        not is_placeholder_title(t.title) for t, _ in topics_with_notes
    )
    if not has_any_notes and not has_descriptive_topic and is_placeholder_title(section.title):
        raise InsufficientTopicContextError(
            f"Section '{section.title}' does not contain enough descriptive topic titles or study notes. "
            f"{DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE}"
        )


def parse_structured_json_object(raw_content: str, *, empty_error: str = "AI returned an empty response.") -> dict[str, Any]:
    """Extract and parse a JSON object from raw AI text or markdown code fences."""
    if not raw_content or not raw_content.strip():
        raise InvalidAssessmentDataError(empty_error)

    cleaned = raw_content.strip()
    try:
        direct = json.loads(cleaned)
    except json.JSONDecodeError:
        direct = None

    if direct is not None:
        if not isinstance(direct, dict):
            raise InvalidAssessmentDataError("AI response must be a JSON object.")
        return direct

    candidates: list[str] = []
    fence_match = JSON_CODE_BLOCK_RE.search(cleaned)
    if fence_match:
        candidates.append(fence_match.group(1).strip())

    first_brace = cleaned.find("{")
    last_brace = cleaned.rfind("}")
    if first_brace != -1 and last_brace > first_brace:
        candidates.append(cleaned[first_brace : last_brace + 1].strip())

    last_exc: json.JSONDecodeError | None = None
    for candidate in candidates:
        try:
            data = json.loads(candidate)
        except json.JSONDecodeError as exc:
            last_exc = exc
            continue
        if not isinstance(data, dict):
            raise InvalidAssessmentDataError("AI response must be a JSON object.")
        return data

    if last_exc is not None:
        raise InvalidAssessmentDataError(
            f"AI response did not contain valid JSON: {last_exc.msg}"
        ) from last_exc
    raise InvalidAssessmentDataError("AI response did not contain a valid JSON object.")


def raise_if_insufficient_context(payload: dict[str, Any]) -> None:
    """Raise InsufficientTopicContextError if the AI reported insufficient/conflicting context."""
    raw_status = payload.get("status")
    if not (isinstance(raw_status, str) and raw_status.strip().lower() == "insufficient_context"):
        return
    try:
        insufficient = InsufficientContextAssessmentSchema.model_validate(
            {**payload, "status": "insufficient_context"}
        )
    except ValidationError as exc:
        raise InsufficientTopicContextError(DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE) from exc

    message = insufficient.message.strip()
    if not message:
        message = DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE
    elif "note" not in message.lower() and "description" not in message.lower():
        message = f"{message.rstrip('.')} — {DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE}"
    raise InsufficientTopicContextError(message)


def validate_generated_assessment_payload(
    payload: dict[str, Any],
    *,
    expected_count: int,
) -> GeneratedAssessmentSchema:
    """Validate Schema A/B MCQ payloads from AI, fitting oversized strings safely."""
    raise_if_insufficient_context(payload)

    normalized_payload = dict(payload)
    if "title" in normalized_payload:
        normalized_payload["title"] = fit_generated_text(
            normalized_payload["title"], Assessment.MAX_TITLE_LENGTH
        )
    raw_questions = normalized_payload.get("questions")
    if isinstance(raw_questions, list):
        fitted_questions: list[Any] = []
        for q in raw_questions:
            if isinstance(q, dict):
                q_copy = dict(q)
                if "prompt" in q_copy:
                    q_copy["prompt"] = fit_generated_text(
                        q_copy["prompt"], AssessmentQuestion.MAX_PROMPT_LENGTH
                    )
                if "explanation" in q_copy:
                    q_copy["explanation"] = fit_generated_text(
                        q_copy["explanation"], AssessmentQuestion.MAX_EXPLANATION_LENGTH
                    )
                if "tested_concept" in q_copy:
                    q_copy["tested_concept"] = fit_generated_text(
                        q_copy["tested_concept"], AssessmentQuestion.MAX_CONCEPT_LENGTH
                    )
                fitted_questions.append(q_copy)
            else:
                fitted_questions.append(q)
        normalized_payload["questions"] = fitted_questions

    try:
        validated = GeneratedAssessmentSchema.model_validate(normalized_payload)
    except ValidationError as exc:
        raise InvalidAssessmentDataError(
            f"AI generated malformed or incomplete MCQ assessment data: {exc}"
        ) from exc

    if len(validated.questions) != expected_count:
        raise InvalidAssessmentDataError(
            f"Expected {expected_count} generated questions, got {len(validated.questions)}."
        )
    return validated
