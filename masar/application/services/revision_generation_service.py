"""Application service for AI-powered flashcard and short MCQ revision quiz generation."""

from dataclasses import replace
from typing import Any

from pydantic import ValidationError

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.application.interfaces.repositories.revision_repository import RevisionRepository
from masar.application.schemas.revision import (
    FlashcardGenerationRequestSchema,
    GeneratedFlashcardsSchema,
    RevisionQuizGenerationRequestSchema,
)
from masar.application.services._generation_helpers import (
    ensure_sufficient_section_context,
    ensure_sufficient_topic_context,
    fit_generated_text,
    format_secondary_parent_context,
    format_section_item_entry,
    format_topic_primary_lines,
    parse_structured_json_object,
    raise_if_insufficient_context,
    validate_generated_assessment_payload,
)
from masar.application.services.ai_service import AIService
from masar.application.services.journey_service import JourneyService
from masar.application.services.learning_objective_service import LearningObjectiveService
from masar.application.services.note_service import NoteService
from masar.application.services.project_requirement_service import ProjectRequirementService
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.exceptions.revision import (
    InvalidRevisionDataError,
    RevisionScheduleNotFoundError,
)
from masar.domain.models.ai import ChatMessage
from masar.domain.models.assessment import Assessment, AssessmentQuestion
from masar.domain.models.journey import Journey
from masar.domain.models.learning_objective import LearningObjective
from masar.domain.models.note import Note
from masar.domain.models.project_requirement import ProjectRequirement
from masar.domain.models.revision import (
    TARGET_TYPE_SECTION,
    TARGET_TYPE_TOPIC,
    Flashcard,
    RevisionSchedule,
)
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic
from masar.domain.services.spaced_repetition import SpacedRepetitionEngine


class RevisionGenerationService:
    """Generates, validates, persists, and reuses flashcards and short revision MCQ quizzes."""

    DEFAULT_FLASHCARD_COUNT = 5
    DEFAULT_QUIZ_QUESTION_COUNT = 3
    DEFAULT_QUIZ_DIFFICULTY = "medium"

    def __init__(
        self,
        ai_service: AIService,
        revision_repository: RevisionRepository,
        assessment_repository: AssessmentRepository,
        journey_service: JourneyService,
        section_service: SectionService,
        topic_service: TopicService,
        note_service: NoteService,
        scheduler: SpacedRepetitionEngine | None = None,
        learning_objective_service: LearningObjectiveService | None = None,
        project_requirement_service: ProjectRequirementService | None = None,
    ) -> None:
        self._ai_service = ai_service
        self._revision_repo = revision_repository
        self._assessment_repo = assessment_repository
        self._journey_service = journey_service
        self._section_service = section_service
        self._topic_service = topic_service
        self._note_service = note_service
        self._scheduler = scheduler or SpacedRepetitionEngine()
        self._learning_objective_service = learning_objective_service
        self._project_requirement_service = project_requirement_service

    @staticmethod
    def _validate_positive_id(value: int, label: str) -> None:
        if isinstance(value, bool) or value <= 0:
            raise InvalidIdError(f"{label} must be a positive integer.")

    @staticmethod
    def _normalize_target_type(target_type: str) -> str:
        clean = target_type.strip().lower() if isinstance(target_type, str) else ""
        if clean not in RevisionSchedule.VALID_TARGET_TYPES:
            raise InvalidRevisionDataError(
                f"Revision target type must be one of {sorted(RevisionSchedule.VALID_TARGET_TYPES)}."
            )
        return clean

    def _load_target_context(
        self,
        user_id: int,
        target_type: str,
        target_id: int,
    ) -> tuple[Journey, Section, Topic | None, list[tuple[Topic, list[Note]]]]:
        """Load target topic/section curriculum context after enforcing user ownership."""
        if target_type == TARGET_TYPE_TOPIC:
            topic = self._topic_service.get_topic(target_id, user_id=user_id)
            section = self._section_service.get_section(topic.section_id, user_id=user_id)
            journey = self._journey_service.get_journey(section.journey_id, user_id=user_id)
            notes = self._note_service.list_notes(target_id, user_id=user_id)
            return journey, section, topic, [(topic, notes)]

        section = self._section_service.get_section(target_id, user_id=user_id)
        journey = self._journey_service.get_journey(section.journey_id, user_id=user_id)
        topics = self._topic_service.list_topics(target_id, user_id=user_id)
        topics_with_notes = [
            (t, self._note_service.list_notes(t.id, user_id=user_id))
            for t in topics
            if t.id is not None
        ]
        return journey, section, None, topics_with_notes

    def _get_or_init_schedule(
        self,
        *,
        user_id: int,
        target_type: str,
        target_id: int,
        journey: Journey,
        topic: Topic | None,
        topics_with_notes: list[tuple[Topic, list[Note]]],
    ) -> RevisionSchedule:
        existing = self._revision_repo.get_schedule_for_target(user_id, target_type, target_id)
        if existing is not None:
            return existing

        is_eligible = (
            topic is not None and topic.is_completed
            if target_type == TARGET_TYPE_TOPIC
            else len(topics_with_notes) > 0
            and all(t.is_completed for t, _ in topics_with_notes)
        )
        if not is_eligible or journey.id is None:
            raise InvalidRevisionDataError(
                "Revision target must be completed or scheduled before generating revision material."
            )

        return self._revision_repo.add_schedule(
            self._scheduler.create_initial_schedule(
                user_id=user_id,
                journey_id=journey.id,
                target_type=target_type,
                target_id=target_id,
            )
        )

    def _load_rich_topic_metadata(
        self,
        *,
        user_id: int,
        section: Section,
        topics: list[Topic],
    ) -> tuple[
        dict[int, list[LearningObjective]],
        dict[int, list[ProjectRequirement]],
        list[Topic],
    ]:
        objectives_by_topic: dict[int, list[LearningObjective]] = {}
        requirements_by_topic: dict[int, list[ProjectRequirement]] = {}
        for item in topics:
            if item.id is None:
                continue
            if not item.is_project and self._learning_objective_service is not None:
                objectives_by_topic[item.id] = (
                    self._learning_objective_service.list_objectives(
                        item.id, user_id=user_id
                    )
                )
            elif item.is_project and self._project_requirement_service is not None:
                requirements_by_topic[item.id] = (
                    self._project_requirement_service.list_requirements(
                        item.id, user_id=user_id
                    )
                )
        sibling_topics = (
            self._topic_service.list_topics(section.id, user_id=user_id)
            if section.id is not None
            else []
        )
        return objectives_by_topic, requirements_by_topic, sibling_topics

    @staticmethod
    def _ensure_sufficient_context(
        *,
        target_type: str,
        section: Section,
        topic: Topic | None,
        topics_with_notes: list[tuple[Topic, list[Note]]],
        objectives_by_topic: dict[int, list[LearningObjective]] | None = None,
        requirements_by_topic: dict[int, list[ProjectRequirement]] | None = None,
    ) -> None:
        if target_type == TARGET_TYPE_TOPIC and topic is not None:
            notes = topics_with_notes[0][1] if topics_with_notes else []
            objs = (objectives_by_topic or {}).get(topic.id, []) if topic.id else []
            reqs = (requirements_by_topic or {}).get(topic.id, []) if topic.id else []
            ensure_sufficient_topic_context(
                topic=topic,
                notes=notes,
                learning_objectives=objs,
                project_requirements=reqs,
            )
            return
        ensure_sufficient_section_context(
            section=section,
            topics_with_notes=topics_with_notes,
            objectives_by_topic=objectives_by_topic,
            requirements_by_topic=requirements_by_topic,
        )

    @staticmethod
    def _format_target_context_block(
        *,
        target_type: str,
        journey: Journey,
        section: Section,
        topic: Topic | None,
        topics_with_notes: list[tuple[Topic, list[Note]]],
        objectives_by_topic: dict[int, list[LearningObjective]] | None = None,
        requirements_by_topic: dict[int, list[ProjectRequirement]] | None = None,
        sibling_topics: list[Topic] | None = None,
    ) -> str:
        if target_type == TARGET_TYPE_TOPIC and topic is not None:
            notes = topics_with_notes[0][1] if topics_with_notes else []
            objs = (objectives_by_topic or {}).get(topic.id, []) if topic.id else []
            reqs = (requirements_by_topic or {}).get(topic.id, []) if topic.id else []
            primary_block = format_topic_primary_lines(
                topic=topic,
                notes=notes,
                learning_objectives=objs,
                project_requirements=reqs,
                include_target_type_header=True,
            )
            secondary_block = format_secondary_parent_context(
                journey=journey,
                section=section,
                sibling_topics=sibling_topics or (),
                exclude_topic_id=topic.id,
            )
            return (
                "Primary Revision Target (Authoritative):\n"
                f"{primary_block}\n\n"
                "Secondary Parent Context (Supporting only - NEVER override Topic Title, Description, or Notes):\n"
                f"{secondary_block}\n"
            )

        topic_blocks = [
            format_section_item_entry(
                index=idx,
                topic=sec_topic,
                notes=sec_notes,
                learning_objectives=(
                    (objectives_by_topic or {}).get(sec_topic.id, [])
                    if sec_topic.id
                    else []
                ),
                project_requirements=(
                    (requirements_by_topic or {}).get(sec_topic.id, [])
                    if sec_topic.id
                    else []
                ),
            )
            for idx, (sec_topic, sec_notes) in enumerate(topics_with_notes, start=1)
        ]
        topics_text = "\n".join(topic_blocks) if topic_blocks else "(No topics)"
        section_lines = [
            "Primary Revision Target (Authoritative):",
            "- Target Type: Section",
            f"- Section Title: {section.title}",
        ]
        if section.why_it_matters.strip():
            section_lines.append(
                f"- Section Explanation (Why It Matters): {section.why_it_matters.strip()}"
            )
        if section.learning_objectives:
            section_lines.append(
                f"- Section Learning Objectives: {'; '.join(section.learning_objectives)}"
            )
        section_lines.append(f"- Topics and Study Notes in this Section:\n{topics_text}")
        secondary_block = format_secondary_parent_context(
            journey=journey,
            section=section,
            include_section=False,
        )
        return (
            "\n".join(section_lines)
            + "\n\nSecondary Parent Context (Supporting only - NEVER override Section Topics or Notes):\n"
            + f"{secondary_block}\n"
        )

    @classmethod
    def _build_flashcard_prompt_messages(
        cls,
        *,
        target_type: str,
        journey: Journey,
        section: Section,
        topic: Topic | None,
        topics_with_notes: list[tuple[Topic, list[Note]]],
        flashcard_count: int,
        objectives_by_topic: dict[int, list[LearningObjective]] | None = None,
        requirements_by_topic: dict[int, list[ProjectRequirement]] | None = None,
        sibling_topics: list[Topic] | None = None,
    ) -> list[ChatMessage]:
        system_prompt = (
            "You are an expert spaced-repetition tutor creating concise, high-signal flashcards "
            "strictly focused on the learner's selected revision target.\n\n"
            "Subject Priority Rules:\n"
            "1. The Primary Revision Target (Topic Title/Description/Objectives/Project Scope/Notes for topic targets, "
            "or Section Title/Explanation and its Topics/Notes for section targets) is the AUTHORITATIVE subject.\n"
            "2. Secondary Parent Context is supporting curriculum context only and MUST NEVER override, replace, or "
            "steer content away from a clearly different selected topic.\n"
            "3. Empty Study Notes alone does NOT make context insufficient when Topic Description, Objectives/Project Scope, "
            "or aligned Section/Journey roadmap context defines a clear subject.\n"
            "4. Only return Schema B when the target is ambiguous/underspecified without descriptions/notes/objectives, or "
            "clearly conflicts with parent context without clarifying details.\n\n"
            "Output Contract:\n"
            "Return ONLY a single valid JSON object matching ONE of these schemas:\n\n"
            "Schema A - Sufficient context:\n"
            "{\n"
            '  "status": "ok",\n'
            '  "flashcards": [\n'
            "    {\n"
            '      "front": "Clear recall question, concept, or prompt (max 1000 chars)",\n'
            '      "back": "Concise, accurate answer or explanation (max 2000 chars)",\n'
            '      "topic_id": 123\n'
            "    }\n"
            "  ]\n"
            "}\n"
            "(Omit topic_id or set null if not tied to a single topic ID.)\n\n"
            "Schema B - Insufficient, ambiguous, or conflicting context:\n"
            "{\n"
            '  "status": "insufficient_context",\n'
            '  "message": "Clear explanation asking the user to add topic details or study notes."\n'
            "}\n\n"
            f"Generate EXACTLY {flashcard_count} distinct flashcards."
        )
        context_block = cls._format_target_context_block(
            target_type=target_type,
            journey=journey,
            section=section,
            topic=topic,
            topics_with_notes=topics_with_notes,
            objectives_by_topic=objectives_by_topic,
            requirements_by_topic=requirements_by_topic,
            sibling_topics=sibling_topics,
        )
        user_prompt = (
            f"{context_block}\n"
            f"Requirements:\n"
            f"- Exact flashcard count: {flashcard_count}\n"
        )
        return [
            ChatMessage(role="system", content=system_prompt),
            ChatMessage(role="user", content=user_prompt),
        ]

    @classmethod
    def _build_quiz_prompt_messages(
        cls,
        *,
        target_type: str,
        journey: Journey,
        section: Section,
        topic: Topic | None,
        topics_with_notes: list[tuple[Topic, list[Note]]],
        question_count: int,
        difficulty: str,
        objectives_by_topic: dict[int, list[LearningObjective]] | None = None,
        requirements_by_topic: dict[int, list[ProjectRequirement]] | None = None,
        sibling_topics: list[Topic] | None = None,
    ) -> list[ChatMessage]:
        system_prompt = (
            "You are an expert assessment designer creating a short MCQ revision quiz "
            "strictly focused on the learner's selected revision target.\n\n"
            "Subject Priority Rules:\n"
            "1. The Primary Revision Target (Topic Title/Description/Objectives/Project Scope/Notes for topic targets, "
            "or Section Title/Explanation and its Topics/Notes for section targets) is the AUTHORITATIVE subject.\n"
            "2. Secondary Parent Context is supporting curriculum context only and MUST NEVER override, replace, or "
            "steer questions away from an explicitly different selected topic.\n"
            "3. Empty Study Notes alone does NOT make context insufficient when Topic Description, Objectives/Project Scope, "
            "or aligned Section/Journey roadmap context defines a clear subject.\n"
            "4. Only return Schema B when the target is ambiguous/underspecified without descriptions/notes/objectives, or "
            "clearly conflicts with parent context without clarifying details.\n\n"
            "Output Contract:\n"
            "Return ONLY a single valid JSON object matching ONE of these schemas:\n\n"
            "Schema A - Sufficient context:\n"
            "{\n"
            '  "status": "ok",\n'
            '  "title": "Concise revision quiz title anchored in the selected target (max 200 chars)",\n'
            '  "questions": [\n'
            "    {\n"
            '      "prompt": "Clear question text focused strictly on the selected target",\n'
            '      "options": ["Option A", "Option B", "Option C", "Option D"],\n'
            '      "correct_option_index": 0,\n'
            '      "explanation": "Why the correct option is accurate and distractors are wrong",\n'
            '      "tested_concept": "Specific concept evaluated",\n'
            '      "difficulty": "easy | medium | hard"\n'
            "    }\n"
            "  ]\n"
            "}\n\n"
            "Schema B - Insufficient, ambiguous, or conflicting context:\n"
            "{\n"
            '  "status": "insufficient_context",\n'
            '  "message": "Clear explanation asking the user to add topic details or study notes."\n'
            "}\n\n"
            "Rules for Schema A:\n"
            f"- Generate EXACTLY {question_count} questions.\n"
            "- Every question MUST have 4 distinct options and integer correct_option_index (0..3).\n"
            "- Every question MUST include non-empty explanation (<1200 chars), tested_concept (<150 chars), and difficulty."
        )
        context_block = cls._format_target_context_block(
            target_type=target_type,
            journey=journey,
            section=section,
            topic=topic,
            topics_with_notes=topics_with_notes,
            objectives_by_topic=objectives_by_topic,
            requirements_by_topic=requirements_by_topic,
            sibling_topics=sibling_topics,
        )
        user_prompt = (
            f"{context_block}\n"
            "Requirements:\n"
            f"- Exact question count: {question_count}\n"
            f"- Target difficulty: {difficulty}\n"
        )
        return [
            ChatMessage(role="system", content=system_prompt),
            ChatMessage(role="user", content=user_prompt),
        ]

    @staticmethod
    def _validate_generated_flashcards(
        payload: dict[str, Any],
        *,
        expected_count: int,
    ) -> GeneratedFlashcardsSchema:
        raise_if_insufficient_context(payload)

        normalized_payload = dict(payload)
        raw_cards = normalized_payload.get("flashcards")
        if isinstance(raw_cards, list):
            fitted_cards: list[Any] = []
            for card in raw_cards:
                if isinstance(card, dict):
                    c_copy = dict(card)
                    if "front" in c_copy:
                        c_copy["front"] = fit_generated_text(
                            c_copy["front"], Flashcard.MAX_FRONT_LENGTH
                        )
                    if "back" in c_copy:
                        c_copy["back"] = fit_generated_text(
                            c_copy["back"], Flashcard.MAX_BACK_LENGTH
                        )
                    fitted_cards.append(c_copy)
                else:
                    fitted_cards.append(card)
            normalized_payload["flashcards"] = fitted_cards

        try:
            validated = GeneratedFlashcardsSchema.model_validate(normalized_payload)
        except ValidationError as exc:
            raise InvalidRevisionDataError(
                f"AI generated malformed or incomplete flashcard data: {exc}"
            ) from exc

        if len(validated.flashcards) != expected_count:
            raise InvalidRevisionDataError(
                f"Expected {expected_count} generated flashcards, got {len(validated.flashcards)}."
            )
        return validated

    def get_flashcards(
        self,
        user_id: int,
        target_type: str,
        target_id: int,
    ) -> list[Flashcard]:
        """Return persisted flashcards belonging to the user for a revision target."""
        self._validate_positive_id(user_id, "User ID")
        clean_type = self._normalize_target_type(target_type)
        self._validate_positive_id(target_id, f"{clean_type.title()} ID")
        self._load_target_context(user_id, clean_type, target_id)

        schedule = self._revision_repo.get_schedule_for_target(user_id, clean_type, target_id)
        if schedule is None or schedule.id is None:
            return []
        return self._revision_repo.list_flashcards(schedule.id, user_id)

    def generate_flashcards(
        self,
        user_id: int,
        target_type: str,
        target_id: int,
        *,
        flashcard_count: int = DEFAULT_FLASHCARD_COUNT,
        regenerate: bool = False,
    ) -> list[Flashcard]:
        """Generate or reuse persisted AI flashcards grounded in the target's learning content."""
        self._validate_positive_id(user_id, "User ID")
        clean_type = self._normalize_target_type(target_type)
        self._validate_positive_id(target_id, f"{clean_type.title()} ID")

        try:
            params = FlashcardGenerationRequestSchema(
                flashcard_count=flashcard_count,
                regenerate=regenerate,
            )
        except ValidationError as exc:
            raise InvalidRevisionDataError(
                f"Invalid flashcard generation parameters: {exc}"
            ) from exc

        journey, section, topic, topics_with_notes = self._load_target_context(
            user_id, clean_type, target_id
        )
        schedule = self._get_or_init_schedule(
            user_id=user_id,
            target_type=clean_type,
            target_id=target_id,
            journey=journey,
            topic=topic,
            topics_with_notes=topics_with_notes,
        )
        assert schedule.id is not None

        existing = self._revision_repo.list_flashcards(schedule.id, user_id)
        if existing and not params.regenerate:
            return existing

        objectives_by_topic, requirements_by_topic, sibling_topics = (
            self._load_rich_topic_metadata(
                user_id=user_id,
                section=section,
                topics=[t for t, _ in topics_with_notes],
            )
        )

        self._ensure_sufficient_context(
            target_type=clean_type,
            section=section,
            topic=topic,
            topics_with_notes=topics_with_notes,
            objectives_by_topic=objectives_by_topic,
            requirements_by_topic=requirements_by_topic,
        )

        messages = self._build_flashcard_prompt_messages(
            target_type=clean_type,
            journey=journey,
            section=section,
            topic=topic,
            topics_with_notes=topics_with_notes,
            flashcard_count=params.flashcard_count,
            objectives_by_topic=objectives_by_topic,
            requirements_by_topic=requirements_by_topic,
            sibling_topics=sibling_topics,
        )
        ai_response = self._ai_service.chat(messages, temperature=0.3)
        parsed = parse_structured_json_object(
            ai_response.content,
            empty_error="AI returned an empty response instead of flashcard JSON.",
        )
        validated = self._validate_generated_flashcards(
            parsed, expected_count=params.flashcard_count
        )

        allowed_topic_ids = {t.id for t, _ in topics_with_notes if t.id is not None}
        cards: list[Flashcard] = []
        for item in validated.flashcards:
            if clean_type == TARGET_TYPE_TOPIC:
                card_topic_id: int | None = target_id
            elif item.topic_id in allowed_topic_ids:
                card_topic_id = item.topic_id
            else:
                card_topic_id = None
            cards.append(
                Flashcard(
                    schedule_id=schedule.id,
                    user_id=user_id,
                    topic_id=card_topic_id,
                    front=item.front,
                    back=item.back,
                )
            )
        return self._revision_repo.replace_flashcards(schedule.id, user_id, cards)

    def get_revision_quiz(
        self,
        user_id: int,
        target_type: str,
        target_id: int,
    ) -> Assessment | None:
        """Return the persisted MCQ revision quiz for a user's revision target, if any."""
        self._validate_positive_id(user_id, "User ID")
        clean_type = self._normalize_target_type(target_type)
        self._validate_positive_id(target_id, f"{clean_type.title()} ID")
        self._load_target_context(user_id, clean_type, target_id)

        schedule = self._revision_repo.get_schedule_for_target(user_id, clean_type, target_id)
        if schedule is None or schedule.revision_assessment_id is None:
            return None
        assessment = self._assessment_repo.get_assessment_by_id(schedule.revision_assessment_id)
        if assessment is None:
            return None
        assessment.verify_ownership(user_id)
        return assessment

    def generate_revision_quiz(
        self,
        user_id: int,
        target_type: str,
        target_id: int,
        *,
        question_count: int = DEFAULT_QUIZ_QUESTION_COUNT,
        difficulty: str = DEFAULT_QUIZ_DIFFICULTY,
        regenerate: bool = False,
    ) -> Assessment:
        """Generate or reuse a short MCQ revision quiz stored in AssessmentRepository."""
        self._validate_positive_id(user_id, "User ID")
        clean_type = self._normalize_target_type(target_type)
        self._validate_positive_id(target_id, f"{clean_type.title()} ID")

        try:
            params = RevisionQuizGenerationRequestSchema(
                question_count=question_count,
                difficulty=difficulty,  # type: ignore[arg-type]
                regenerate=regenerate,
            )
        except ValidationError as exc:
            raise InvalidRevisionDataError(
                f"Invalid revision quiz generation parameters: {exc}"
            ) from exc

        journey, section, topic, topics_with_notes = self._load_target_context(
            user_id, clean_type, target_id
        )
        schedule = self._get_or_init_schedule(
            user_id=user_id,
            target_type=clean_type,
            target_id=target_id,
            journey=journey,
            topic=topic,
            topics_with_notes=topics_with_notes,
        )

        if schedule.revision_assessment_id is not None and not params.regenerate:
            existing = self._assessment_repo.get_assessment_by_id(
                schedule.revision_assessment_id
            )
            if existing is not None and existing.user_id == user_id:
                return existing

        objectives_by_topic, requirements_by_topic, sibling_topics = (
            self._load_rich_topic_metadata(
                user_id=user_id,
                section=section,
                topics=[t for t, _ in topics_with_notes],
            )
        )

        self._ensure_sufficient_context(
            target_type=clean_type,
            section=section,
            topic=topic,
            topics_with_notes=topics_with_notes,
            objectives_by_topic=objectives_by_topic,
            requirements_by_topic=requirements_by_topic,
        )

        messages = self._build_quiz_prompt_messages(
            target_type=clean_type,
            journey=journey,
            section=section,
            topic=topic,
            topics_with_notes=topics_with_notes,
            question_count=params.question_count,
            difficulty=params.difficulty,
            objectives_by_topic=objectives_by_topic,
            requirements_by_topic=requirements_by_topic,
            sibling_topics=sibling_topics,
        )
        ai_response = self._ai_service.chat(messages, temperature=0.3)
        parsed = parse_structured_json_object(
            ai_response.content,
            empty_error="AI returned an empty response instead of revision quiz JSON.",
        )
        validated = validate_generated_assessment_payload(
            parsed, expected_count=params.question_count
        )

        if clean_type == TARGET_TYPE_TOPIC:
            anchor_topic_id = target_id
        else:
            assert topics_with_notes and topics_with_notes[0][0].id is not None
            anchor_topic_id = topics_with_notes[0][0].id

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
            for index, q in enumerate(validated.questions)
        ]
        assessment = Assessment(
            topic_id=anchor_topic_id,
            user_id=user_id,
            title=validated.title,
            questions=questions,
        )
        saved_assessment = self._assessment_repo.add_assessment(assessment)
        assert saved_assessment.id is not None
        self._revision_repo.update_schedule(
            replace(schedule, revision_assessment_id=saved_assessment.id)
        )
        return saved_assessment

    def generate_flashcards_for_schedule(
        self,
        schedule_id: int,
        user_id: int,
        *,
        flashcard_count: int = DEFAULT_FLASHCARD_COUNT,
        regenerate: bool = False,
    ) -> list[Flashcard]:
        """Generate or reuse flashcards identified by schedule ID after ownership check."""
        schedule = self._require_owned_schedule(schedule_id, user_id)
        return self.generate_flashcards(
            user_id,
            schedule.target_type,
            schedule.target_id,
            flashcard_count=flashcard_count,
            regenerate=regenerate,
        )

    def generate_revision_quiz_for_schedule(
        self,
        schedule_id: int,
        user_id: int,
        *,
        question_count: int = DEFAULT_QUIZ_QUESTION_COUNT,
        difficulty: str = DEFAULT_QUIZ_DIFFICULTY,
        regenerate: bool = False,
    ) -> Assessment:
        """Generate or reuse a revision quiz identified by schedule ID after ownership check."""
        schedule = self._require_owned_schedule(schedule_id, user_id)
        return self.generate_revision_quiz(
            user_id,
            schedule.target_type,
            schedule.target_id,
            question_count=question_count,
            difficulty=difficulty,
            regenerate=regenerate,
        )

    def _require_owned_schedule(self, schedule_id: int, user_id: int) -> RevisionSchedule:
        self._validate_positive_id(schedule_id, "Revision schedule ID")
        self._validate_positive_id(user_id, "User ID")
        schedule = self._revision_repo.get_schedule_by_id(schedule_id)
        if schedule is None:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {schedule_id} was not found."
            )
        schedule.verify_ownership(user_id)
        return schedule
