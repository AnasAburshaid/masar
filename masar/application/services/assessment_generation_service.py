"""Application service for AI-powered MCQ assessment generation."""

from typing import Any

from pydantic import ValidationError

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.application.schemas.assessment import (
    AssessmentGenerationRequestSchema,
    GeneratedAssessmentSchema,
)
from masar.application.services._generation_helpers import (
    ensure_sufficient_topic_context,
    format_secondary_parent_context,
    format_topic_primary_lines,
    parse_structured_json_object,
    validate_generated_assessment_payload,
)
from masar.application.services.ai_service import AIService
from masar.application.services.journey_service import JourneyService
from masar.application.services.learning_objective_service import LearningObjectiveService
from masar.application.services.note_service import NoteService
from masar.application.services.project_requirement_service import ProjectRequirementService
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions.assessment import InvalidAssessmentDataError
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.models.ai import ChatMessage
from masar.domain.models.assessment import Assessment, AssessmentQuestion
from masar.domain.models.journey import Journey
from masar.domain.models.learning_objective import LearningObjective
from masar.domain.models.note import Note
from masar.domain.models.project_requirement import ProjectRequirement
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic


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
        learning_objective_service: LearningObjectiveService | None = None,
        project_requirement_service: ProjectRequirementService | None = None,
    ) -> None:
        self._ai_service = ai_service
        self._journey_service = journey_service
        self._section_service = section_service
        self._topic_service = topic_service
        self._note_service = note_service
        self._assessment_repository = assessment_repository
        self._learning_objective_service = learning_objective_service
        self._project_requirement_service = project_requirement_service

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
        learning_objectives, project_requirements, sibling_topics = (
            self._load_topic_context_details(
                topic=topic,
                section=section,
                user_id=user_id,
            )
        )

        self._ensure_sufficient_topic_context(
            topic=topic,
            notes=notes,
            learning_objectives=learning_objectives,
            project_requirements=project_requirements,
        )

        messages = self._build_prompt_messages(
            journey=journey,
            section=section,
            topic=topic,
            notes=notes,
            question_count=params.question_count,
            difficulty=params.difficulty,
            learning_objectives=learning_objectives,
            project_requirements=project_requirements,
            sibling_topics=sibling_topics,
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

    def _load_topic_context_details(
        self,
        *,
        topic: Topic,
        section: Section,
        user_id: int,
    ) -> tuple[list[LearningObjective], list[ProjectRequirement], list[Topic]]:
        """Load objectives/requirements and section sibling topics for prompt enrichment."""
        learning_objectives: list[LearningObjective] = []
        project_requirements: list[ProjectRequirement] = []
        if topic.id is not None:
            if not topic.is_project and self._learning_objective_service is not None:
                learning_objectives = self._learning_objective_service.list_objectives(
                    topic.id, user_id=user_id
                )
            elif topic.is_project and self._project_requirement_service is not None:
                project_requirements = self._project_requirement_service.list_requirements(
                    topic.id, user_id=user_id
                )
        sibling_topics = (
            self._topic_service.list_topics(section.id, user_id=user_id)
            if section.id is not None
            else []
        )
        return learning_objectives, project_requirements, sibling_topics

    @classmethod
    def _ensure_sufficient_topic_context(
        cls,
        *,
        topic: Topic,
        notes: list[Note],
        learning_objectives: list[LearningObjective] | None = None,
        project_requirements: list[ProjectRequirement] | None = None,
    ) -> None:
        ensure_sufficient_topic_context(
            topic=topic,
            notes=notes,
            learning_objectives=learning_objectives or (),
            project_requirements=project_requirements or (),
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
        learning_objectives: list[LearningObjective] | None = None,
        project_requirements: list[ProjectRequirement] | None = None,
        sibling_topics: list[Topic] | None = None,
    ) -> list[ChatMessage]:
        primary_subject_block = format_topic_primary_lines(
            topic=topic,
            notes=notes,
            learning_objectives=learning_objectives or (),
            project_requirements=project_requirements or (),
        )
        secondary_parent_block = format_secondary_parent_context(
            journey=journey,
            section=section,
            sibling_topics=sibling_topics or (),
            exclude_topic_id=topic.id,
        )

        system_prompt = (
            "You are an expert assessment designer creating high-signal multiple-choice "
            "questions (MCQs) strictly focused on the learner's selected topic.\n"
            "Evaluate whether the Primary Assessment Subject (Topic Title, Topic Description, "
            "Learning Objectives / Project Scope, and Topic Study Notes) together with aligned "
            "Section and Journey curriculum context give a clear technical scope.\n\n"
            "Subject Priority Rules:\n"
            "1. Topic Title and Topic Study Notes are the AUTHORITATIVE definition of the assessment subject, "
            "alongside Topic Description, Learning Objectives, and Project Scope.\n"
            "2. Section Title, Section Explanation, Other Items in Same Section, Journey Title, Journey Description, "
            "Goals, and Target Skills are SECONDARY supporting curriculum context only; use them to understand the "
            "topic's intended scope when the topic belongs to that roadmap (including roadmap modules that define "
            "Topic Description or sit cleanly inside a coherent phase even if no separate Topic Study Notes have been written yet).\n"
            "3. Parent context (Section or Journey) MUST NEVER override, replace, or steer questions away "
            "from an explicitly different Topic Title, Topic Description, or Topic Study Notes.\n"
            "4. Empty Topic Study Notes alone is NOT a reason to reject a well-defined curriculum topic when "
            "Topic Description, Objectives/Project Scope, or aligned Section/Journey roadmap context clearly defines the subject.\n"
            "5. If Topic Title clearly conflicts with the parent context without clarifying description or study notes "
            "(for example, 'Batman' inside a '.NET Architecture' sprint), or is purely generic/underspecified without "
            "description, objectives, or notes, return Schema B instead of falling back to Section/Journey questions.\n\n"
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
            "- Focus specifically on the selected Topic Title and incorporate Topic Description, Objectives/Project Scope, and Topic Study Notes when present."
        )

        user_prompt = (
            "Evaluate the topic context and either generate a topic MCQ assessment or report insufficient context:\n\n"
            "Primary Assessment Subject (Authoritative):\n"
            f"{primary_subject_block}\n\n"
            "Secondary Parent Context (Supporting only - NEVER override Topic Title, Description, or Study Notes):\n"
            f"{secondary_parent_block}\n\n"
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
        return parse_structured_json_object(
            raw_content,
            empty_error="AI returned an empty response instead of MCQ JSON.",
        )

    @staticmethod
    def _validate_generated_payload(
        payload: dict[str, Any],
        *,
        expected_count: int,
    ) -> GeneratedAssessmentSchema:
        return validate_generated_assessment_payload(
            payload, expected_count=expected_count
        )
