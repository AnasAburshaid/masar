"""Shared structured-output parsing, prompt context formatting, and guard helpers."""

from collections.abc import Sequence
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
from masar.domain.models.journey import Journey
from masar.domain.models.learning_objective import LearningObjective
from masar.domain.models.note import Note
from masar.domain.models.project_requirement import ProjectRequirement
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


def _has_project_details_context(topic: Topic) -> bool:
    """Return True if a project item carries meaningful project overview/objectives/deliverables."""
    details = topic.project_details
    if details is None:
        return False
    return bool(
        details.description.strip()
        or details.objectives
        or details.deliverables
        or details.technologies
    )


def ensure_sufficient_topic_context(
    *,
    topic: Topic,
    notes: Sequence[Note],
    learning_objectives: Sequence[LearningObjective] = (),
    project_requirements: Sequence[ProjectRequirement] = (),
) -> None:
    """Reject clearly non-descriptive placeholder topics when no written context exists."""
    if any(note.content.strip() for note in notes):
        return
    if topic.description.strip():
        return
    if any(obj.description.strip() for obj in learning_objectives):
        return
    if any(req.description.strip() for req in project_requirements):
        return
    if _has_project_details_context(topic):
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
    objectives_by_topic: dict[int, list[LearningObjective]] | None = None,
    requirements_by_topic: dict[int, list[ProjectRequirement]] | None = None,
) -> None:
    """Reject sections that lack descriptive topics, curriculum metadata, and study notes."""
    if not topics_with_notes:
        raise InsufficientTopicContextError(
            f"Section '{section.title}' has no topics to generate revision material from. "
            f"{DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE}"
        )
    has_any_notes = any(
        any(n.content.strip() for n in notes) for _, notes in topics_with_notes
    )
    has_topic_metadata = any(
        t.description.strip()
        or _has_project_details_context(t)
        or (
            t.id is not None
            and bool(
                (objectives_by_topic or {}).get(t.id)
                or (requirements_by_topic or {}).get(t.id)
            )
        )
        for t, _ in topics_with_notes
    )
    has_section_metadata = bool(
        section.why_it_matters.strip() or section.learning_objectives
    )
    has_descriptive_topic = any(
        not is_placeholder_title(t.title) for t, _ in topics_with_notes
    )
    if (
        not has_any_notes
        and not has_topic_metadata
        and not has_section_metadata
        and not has_descriptive_topic
        and is_placeholder_title(section.title)
    ):
        raise InsufficientTopicContextError(
            f"Section '{section.title}' does not contain enough descriptive topic titles or study notes. "
            f"{DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE}"
        )


def format_topic_primary_lines(
    *,
    topic: Topic,
    notes: Sequence[Note],
    learning_objectives: Sequence[LearningObjective] = (),
    project_requirements: Sequence[ProjectRequirement] = (),
    include_target_type_header: bool = False,
) -> str:
    """Format the authoritative subject block for a single topic/module/project."""
    lines: list[str] = []
    if include_target_type_header:
        lines.append("- Target Type: Topic")
    lines.append(f"- Topic Title: {topic.title}")
    if topic.item_type and topic.item_type != "topic":
        lines.append(f"- Item Type: {topic.item_type}")
    if topic.description.strip():
        lines.append(f"- Topic Description: {topic.description.strip()}")

    objective_lines = [
        f"  * {obj.description.strip()}"
        for obj in learning_objectives
        if obj.description.strip()
    ]
    if objective_lines:
        lines.append("- Topic Learning Objectives:")
        lines.extend(objective_lines)

    if topic.is_project:
        project_parts: list[str] = []
        details = topic.project_details
        if details is not None:
            if details.description.strip():
                project_parts.append(f"  * Overview: {details.description.strip()}")
            if details.objectives:
                project_parts.append(f"  * Project Objectives: {'; '.join(details.objectives)}")
            if details.deliverables:
                project_parts.append(f"  * Expected Deliverables: {'; '.join(details.deliverables)}")
            if details.technologies:
                project_parts.append(f"  * Technologies: {', '.join(details.technologies)}")
        req_lines = [
            f"  * [{req.requirement_type}] {req.description.strip()}"
            for req in project_requirements
            if req.description.strip()
        ]
        if project_parts or req_lines:
            lines.append("- Project Scope & Requirements:")
            lines.extend(project_parts)
            lines.extend(req_lines)

    notes_section = (
        "\n".join(f"- {note.content}" for note in notes)
        if notes
        else "(No study notes recorded for this topic yet.)"
    )
    lines.append(f"- Topic Study Notes:\n{notes_section}")
    return "\n".join(lines)


def format_secondary_parent_context(
    *,
    journey: Journey,
    section: Section,
    sibling_topics: Sequence[Topic] = (),
    exclude_topic_id: int | None = None,
    include_section: bool = True,
) -> str:
    """Format supporting section/phase and journey curriculum context."""
    lines: list[str] = []
    if include_section:
        lines.append(f"- Section Title: {section.title}")
        if section.duration.strip():
            lines.append(f"- Section Duration: {section.duration.strip()}")
        if section.why_it_matters.strip():
            lines.append(f"- Why This Section Matters: {section.why_it_matters.strip()}")
        if section.learning_objectives:
            lines.append(
                f"- Section Learning Objectives: {'; '.join(section.learning_objectives)}"
            )
        siblings = [
            item
            for item in sibling_topics
            if exclude_topic_id is None or item.id != exclude_topic_id
        ]
        if siblings:
            sibling_labels = [
                f"{item.title} ({item.description.strip()})"
                if item.description.strip()
                else item.title
                for item in siblings[:12]
            ]
            lines.append(
                f"- Other Items in Same Section ({len(siblings)} total): {'; '.join(sibling_labels)}"
            )

    journey_desc = journey.description.strip() if journey.description else "None provided"
    lines.append(f"- Journey Title: {journey.title}")
    lines.append(f"- Journey Description: {journey_desc}")
    if journey.goals:
        lines.append(f"- Journey Goals: {'; '.join(journey.goals[:6])}")
    if journey.target_skills:
        lines.append(f"- Journey Target Skills: {'; '.join(journey.target_skills[:10])}")
    return "\n".join(lines)


def format_section_item_entry(
    *,
    index: int,
    topic: Topic,
    notes: Sequence[Note],
    learning_objectives: Sequence[LearningObjective] = (),
    project_requirements: Sequence[ProjectRequirement] = (),
) -> str:
    """Format a section topic/module/project entry including metadata and notes."""
    header = f"{index}. [Topic ID: {topic.id}] {topic.title}"
    if topic.item_type and topic.item_type != "topic":
        header = f"{header} [{topic.item_type}]"
    detail_lines: list[str] = [header]
    if topic.description.strip():
        detail_lines.append(f"  * Description: {topic.description.strip()}")
    for obj in learning_objectives:
        if obj.description.strip():
            detail_lines.append(f"  * Objective: {obj.description.strip()}")
    for req in project_requirements:
        if req.description.strip():
            detail_lines.append(f"  * {req.requirement_type.title()}: {req.description.strip()}")
    if notes:
        detail_lines.extend(f"  * {n.content}" for n in notes)
    else:
        detail_lines.append("  * (No study notes)")
    return "\n".join(detail_lines)


def parse_structured_json_object(
    raw_content: str,
    *,
    empty_error: str = "AI returned an empty response.",
    error_cls: type[Exception] = InvalidAssessmentDataError,
) -> dict[str, Any]:
    """Extract and parse a JSON object from raw AI text or markdown code fences."""
    if not raw_content or not raw_content.strip():
        raise error_cls(empty_error)

    cleaned = raw_content.strip()
    try:
        direct = json.loads(cleaned)
    except json.JSONDecodeError:
        direct = None

    if direct is not None:
        if not isinstance(direct, dict):
            raise error_cls("AI response must be a JSON object.")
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
            raise error_cls("AI response must be a JSON object.")
        return data

    if last_exc is not None:
        raise error_cls(
            f"AI response did not contain valid JSON: {last_exc.msg}"
        ) from last_exc
    raise error_cls("AI response did not contain a valid JSON object.")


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
