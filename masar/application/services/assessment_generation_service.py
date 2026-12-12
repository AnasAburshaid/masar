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
)
from masar.application.services.ai_service import AIService
from masar.application.services.journey_service import JourneyService
from masar.application.services.note_service import NoteService
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions.assessment import InvalidAssessmentDataError
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.models.ai import ChatMessage
from masar.domain.models.assessment import Assessment, AssessmentQuestion
from masar.domain.models.journey import Journey
from masar.domain.models.note import Note
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic

_JSON_CODE_BLOCK_RE = re.compile(
    r"```(?:json)?\s*(.*?)\s*```",
    re.DOTALL | re.IGNORECASE,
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
            "You are an expert technical assessment designer creating high-signal multiple-choice "
            "questions (MCQs) to evaluate deep comprehension of a developer's study topic.\n"
            "You MUST return ONLY a single valid JSON object (no surrounding prose or commentary) "
            "matching this exact schema:\n"
            "{\n"
            '  "title": "Concise assessment title (max 200 chars)",\n'
            '  "questions": [\n'
            "    {\n"
            '      "prompt": "Clear technical question text",\n'
            '      "options": ["Option A", "Option B", "Option C", "Option D"],\n'
            '      "correct_option_index": 0,\n'
            '      "explanation": "Why the correct option is accurate and distractors are wrong",\n'
            '      "tested_concept": "Specific sub-concept evaluated by this question",\n'
            '      "difficulty": "easy | medium | hard"\n'
            "    }\n"
            "  ]\n"
            "}\n"
            "Rules:\n"
            "- Generate the exact requested number of questions.\n"
            "- Every question MUST have exactly 4 distinct answer options.\n"
            "- correct_option_index MUST be an integer from 0 to 3.\n"
            "- Every question MUST include non-empty explanation, tested_concept, and difficulty "
            "('easy', 'medium', or 'hard').\n"
            "- Focus specifically on the selected topic and incorporate the learner's notes when present."
        )

        user_prompt = (
            "Generate a topic MCQ assessment using the following learning context:\n\n"
            f"Journey Title: {journey.title}\n"
            f"Journey Description: {journey_desc}\n"
            f"Section Title: {section.title}\n"
            f"Topic Title: {topic.title}\n"
            f"Topic Notes:\n{notes_section}\n\n"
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
        try:
            validated = GeneratedAssessmentSchema.model_validate(payload)
        except ValidationError as exc:
            raise InvalidAssessmentDataError(
                f"AI generated malformed or incomplete MCQ assessment data: {exc}"
            ) from exc

        if len(validated.questions) != expected_count:
            raise InvalidAssessmentDataError(
                f"Expected {expected_count} generated questions, got {len(validated.questions)}."
            )
        return validated
