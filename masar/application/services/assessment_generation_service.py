"""Application service for AI-powered MCQ assessment generation."""

import json
import re
from typing import Any

from pydantic import ValidationError

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.application.schemas.assessment import (
    AssessmentGenerationRequestSchema,
    GeneratedAssessmentSchema,
    InsufficientContextAssessmentSchema,
)
from masar.application.services.ai_service import AIService
from masar.application.services.journey_service import JourneyService
from masar.application.services.note_service import NoteService
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions.assessment import (
    InsufficientTopicContextError,
    InvalidAssessmentDataError,
)
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.models.ai import ChatMessage
from masar.domain.models.assessment import Assessment, AssessmentQuestion

_MAX_TITLE_LEN = Assessment.MAX_TITLE_LENGTH
_MAX_PROMPT_LEN = AssessmentQuestion.MAX_PROMPT_LENGTH
_MAX_EXPLANATION_LEN = AssessmentQuestion.MAX_EXPLANATION_LENGTH
_MAX_CONCEPT_LEN = AssessmentQuestion.MAX_CONCEPT_LENGTH


def _fit_text(raw: Any, max_len: int) -> Any:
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
from masar.domain.models.journey import Journey
from masar.domain.models.note import Note
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic

_JSON_CODE_BLOCK_RE = re.compile(
    r"```(?:json)?\s*(.*?)\s*```",
    re.DOTALL | re.IGNORECASE,
)
_PLACEHOLDER_TITLE_RE = re.compile(
    r"(?:tbd|todo|placeholder|untitled|none|n/a|na|misc|stuff|notes|review|summary|"
    r"practice|topic|section|chapter|lesson|module|part|week|day|unit|item)"
    r"(?:\s*#?\s*\d+)?",
    re.IGNORECASE,
)
_DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE = (
    "Please provide a clearer topic description or add study notes explaining what this topic covers "
    "before generating an assessment."
)


class AssessmentGenerationService:
    """Generates structured, validated MCQ assessments grounded in topic curriculum context."""

    DEFAULT_QUESTION_COUNT = 5
    DEFAULT_DIFFICULTY = "medium"

    def __init__(
        self,
        ai_service: AIService,
        journey_service: JourneyService,
        section_service: SectionService,
        topic_service: TopicService,
        note_service: NoteService,
        assessment_repository: AssessmentRepository | None = None,
    ) -> None:
        self._ai_service = ai_service
        self._journey_service = journey_service
        self._section_service = section_service
        self._topic_service = topic_service
        self._note_service = note_service
        self._assessment_repository = assessment_repository

    def generate_assessment(
        self,
        topic_id: int,
        user_id: int,
        *,
        question_count: int = DEFAULT_QUESTION_COUNT,
        difficulty: str = DEFAULT_DIFFICULTY,
        persist: bool = True,
    ) -> Assessment:
        """Generate a validated MCQ assessment for a topic and optionally persist it."""
        if isinstance(topic_id, bool) or topic_id <= 0:
            raise InvalidIdError("Topic ID must be a positive integer.")
        if isinstance(user_id, bool) or user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")

        try:
            params = AssessmentGenerationRequestSchema(
                question_count=question_count,
                difficulty=difficulty,  # type: ignore[arg-type]
            )
        except ValidationError as exc:
            raise InvalidAssessmentDataError(
                f"Invalid assessment generation parameters: {exc}"
            ) from exc

        topic = self._topic_service.get_topic(topic_id, user_id=user_id)
        section = self._section_service.get_section(topic.section_id, user_id=user_id)
        journey = self._journey_service.get_journey(section.journey_id, user_id=user_id)
        notes = self._note_service.list_notes(topic_id, user_id=user_id)

        self._ensure_sufficient_topic_context(topic=topic, notes=notes)

        messages = self._build_prompt_messages(
            journey=journey,
            section=section,
            topic=topic,
            notes=notes,
            question_count=params.question_count,
            difficulty=params.difficulty,
        )

        ai_response = self._ai_service.chat(messages, temperature=0.3)
        parsed_payload = self._parse_structured_json(ai_response.content)
        validated_payload = self._validate_generated_payload(
            parsed_payload,
            expected_count=params.question_count,
        )

        questions = [
            AssessmentQuestion(
                order_index=index,
                prompt=q.prompt,
                options=list(q.options),
                correct_option_index=q.correct_option_index,
                explanation=q.explanation,
                tested_concept=q.tested_concept,
                difficulty=q.difficulty,
            )
            for index, q in enumerate(validated_payload.questions)
        ]
        assessment = Assessment(
            topic_id=topic_id,
            user_id=user_id,
            title=validated_payload.title,
            questions=questions,
        )

        if persist and self._assessment_repository is not None:
            return self._assessment_repository.add_assessment(assessment)
        return assessment

    @classmethod
    def _ensure_sufficient_topic_context(cls, *, topic: Topic, notes: list[Note]) -> None:
        """Reject clearly non-descriptive placeholder topics when no study notes exist."""
        if any(note.content.strip() for note in notes):
            return
        normalized = " ".join(topic.title.strip().split())
        alnum_chars = [ch for ch in normalized if ch.isalnum()]
        if len(alnum_chars) < 2 or normalized.isdigit() or _PLACEHOLDER_TITLE_RE.fullmatch(normalized):
            raise InsufficientTopicContextError(
                f"Topic '{topic.title}' does not contain enough context to determine what concepts to test. "
                f"{_DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE}"
            )

    @staticmethod
    def _build_prompt_messages(
        *,
        journey: Journey,
        section: Section,
        topic: Topic,
        notes: list[Note],
        question_count: int,
        difficulty: str,
    ) -> list[ChatMessage]:
        notes_section = (
            "\n".join(f"- {note.content}" for note in notes)
            if notes
            else "(No study notes recorded for this topic yet.)"
        )
        journey_desc = journey.description.strip() if journey.description else "None provided"

        system_prompt = (
            "You are an expert assessment designer creating high-signal multiple-choice "
            "questions (MCQs) strictly focused on the learner's selected topic.\n"
            "First, evaluate whether the Topic Title and Topic Study Notes provide enough clear, "
            "unambiguous information to determine what the assessment must cover.\n\n"
            "Subject Priority Rules:\n"
            "1. Topic Title and Topic Study Notes are the AUTHORITATIVE definition of the assessment subject.\n"
            "2. Section Title, Journey Title, and Journey Description are SECONDARY supporting context only; "
            "use them solely to clarify terminology when the topic genuinely aligns with them.\n"
            "3. Parent context (Section or Journey) MUST NEVER override, replace, or steer questions away "
            "from an explicitly different Topic Title or Topic Study Notes.\n"
            "4. If Topic Title and parent context clearly conflict (for example, the topic names an unrelated "
            "subject with no study notes explaining why it belongs there), do NOT assume the parent context is "
            "what the learner intended.\n"
            "5. If the topic is ambiguous, underspecified, or conflicts with the parent context without "
            "clarifying study notes, do NOT invent unrelated questions or fall back to Section/Journey questions.\n\n"
            "Output Contract:\n"
            "You MUST return ONLY a single valid JSON object (no surrounding prose or commentary) matching ONE "
            "of these two schemas:\n\n"
            "Schema A - When sufficient topic context exists to generate relevant questions:\n"
            "{\n"
            '  "status": "ok",\n'
            '  "title": "Concise assessment title anchored in Topic Title (max 200 chars)",\n'
            '  "questions": [\n'
            "    {\n"
            '      "prompt": "Clear question text focused strictly on the selected topic",\n'
            '      "options": ["Option A", "Option B", "Option C", "Option D"],\n'
            '      "correct_option_index": 0,\n'
            '      "explanation": "Why the correct option is accurate and distractors are wrong",\n'
            '      "tested_concept": "Specific sub-concept evaluated within the selected topic",\n'
            '      "difficulty": "easy | medium | hard"\n'
            "    }\n"
            "  ]\n"
            "}\n\n"
            "Schema B - When topic context is insufficient, ambiguous, or unresolved due to conflict with parent context:\n"
            "{\n"
            '  "status": "insufficient_context",\n'
            '  "message": "Clear explanation asking the user to provide a topic description or study notes for this topic."\n'
            "}\n\n"
            "Rules for Schema A:\n"
            "- Generate the exact requested number of questions.\n"
            "- Every question MUST have exactly 4 distinct answer options.\n"
            "- correct_option_index MUST be an integer from 0 to 3.\n"
            "- Every question MUST include non-empty explanation (concise, under 1200 chars), tested_concept (under 150 chars), and difficulty "
            "('easy', 'medium', or 'hard').\n"
            "- Focus specifically on the selected Topic Title and incorporate Topic Study Notes when present."
        )

        user_prompt = (
            "Evaluate the topic context and either generate a topic MCQ assessment or report insufficient context:\n\n"
            "Primary Assessment Subject (Authoritative):\n"
            f"- Topic Title: {topic.title}\n"
            f"- Topic Study Notes:\n{notes_section}\n\n"
            "Secondary Parent Context (Supporting only - NEVER override Topic Title or Topic Study Notes):\n"
            f"- Section Title: {section.title}\n"
            f"- Journey Title: {journey.title}\n"
            f"- Journey Description: {journey_desc}\n\n"
            "Requirements:\n"
            f"- Exact question count: {question_count}\n"
            f"- Target difficulty: {difficulty}\n"
        )

        return [
            ChatMessage(role="system", content=system_prompt),
            ChatMessage(role="user", content=user_prompt),
        ]

    @staticmethod
    def _parse_structured_json(raw_content: str) -> dict[str, Any]:
        if not raw_content or not raw_content.strip():
            raise InvalidAssessmentDataError("AI returned an empty response instead of MCQ JSON.")

        cleaned = raw_content.strip()
        try:
            direct = json.loads(cleaned)
        except json.JSONDecodeError:
            direct = None

        if direct is not None:
            if not isinstance(direct, dict):
                raise InvalidAssessmentDataError(
                    "AI assessment response must be a JSON object."
                )
            return direct

        candidates: list[str] = []
        fence_match = _JSON_CODE_BLOCK_RE.search(cleaned)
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
                raise InvalidAssessmentDataError(
                    "AI assessment response must be a JSON object."
                )
            return data

        if last_exc is not None:
            raise InvalidAssessmentDataError(
                f"AI response did not contain valid JSON: {last_exc.msg}"
            ) from last_exc
        raise InvalidAssessmentDataError("AI response did not contain a valid JSON object.")

    @staticmethod
    def _validate_generated_payload(
        payload: dict[str, Any],
        *,
        expected_count: int,
    ) -> GeneratedAssessmentSchema:
        raw_status = payload.get("status")
        if isinstance(raw_status, str) and raw_status.strip().lower() == "insufficient_context":
            try:
                insufficient = InsufficientContextAssessmentSchema.model_validate(
                    {**payload, "status": "insufficient_context"}
                )
            except ValidationError as exc:
                raise InsufficientTopicContextError(
                    _DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE
                ) from exc

            message = insufficient.message.strip()
            if not message:
                message = _DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE
            elif "note" not in message.lower() and "description" not in message.lower():
                message = f"{message.rstrip('.')} — {_DEFAULT_INSUFFICIENT_CONTEXT_GUIDANCE}"
            raise InsufficientTopicContextError(message)

        normalized_payload = dict(payload)
        if "title" in normalized_payload:
            normalized_payload["title"] = _fit_text(normalized_payload["title"], _MAX_TITLE_LEN)
        raw_questions = normalized_payload.get("questions")
        if isinstance(raw_questions, list):
            fitted_questions: list[Any] = []
            for q in raw_questions:
                if isinstance(q, dict):
                    q_copy = dict(q)
                    if "prompt" in q_copy:
                        q_copy["prompt"] = _fit_text(q_copy["prompt"], _MAX_PROMPT_LEN)
                    if "explanation" in q_copy:
                        q_copy["explanation"] = _fit_text(
                            q_copy["explanation"], _MAX_EXPLANATION_LEN
                        )
                    if "tested_concept" in q_copy:
                        q_copy["tested_concept"] = _fit_text(
                            q_copy["tested_concept"], _MAX_CONCEPT_LEN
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
