"""Application service for assessment retrieval and attempt lifecycle management."""

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Sequence

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.application.services.journey_service import JourneyService
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions import (
    AccessDeniedError,
    JourneyNotFoundError,
    SectionNotFoundError,
    TopicNotFoundError,
)
from masar.domain.exceptions.assessment import (
    AssessmentAttemptNotFoundError,
    AssessmentNotFoundError,
    InvalidAssessmentDataError,
)
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.models.assessment import (
    Assessment,
    AssessmentAttempt,
    AttemptAnswer,
)
from masar.domain.models.journey import Journey
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic


@dataclass(frozen=True)
class AssessmentLibraryEntry:
    """Enriched assessment summary paired with its parent topic, section, journey, and latest score."""

    assessment: Assessment
    topic_title: str
    section_id: int
    section_title: str
    journey_id: int
    journey_title: str
    completed_attempts_count: int
    latest_attempt: AssessmentAttempt | None


@dataclass(frozen=True)
class AssessmentRecentAttemptEntry:
    """Completed attempt summary paired with parent assessment and topic metadata."""

    attempt: AssessmentAttempt
    assessment_title: str
    topic_id: int
    topic_title: str
    section_title: str
    journey_id: int
    journey_title: str


class AssessmentService:
    """Orchestrates topic assessment queries, attempt starts, server-side grading, and history."""

    def __init__(
        self,
        assessment_repository: AssessmentRepository,
        topic_service: TopicService | None = None,
        section_service: SectionService | None = None,
        journey_service: JourneyService | None = None,
    ) -> None:
        self._assessment_repository = assessment_repository
        self._topic_service = topic_service
        self._section_service = section_service
        self._journey_service = journey_service

    @staticmethod
    def _validate_positive_id(value: int, label: str) -> None:
        if isinstance(value, bool) or value <= 0:
            raise InvalidIdError(f"{label} must be a positive integer.")

    def get_assessment(self, assessment_id: int, user_id: int) -> Assessment:
        """Retrieve an assessment by ID after verifying ownership."""
        self._validate_positive_id(assessment_id, "Assessment ID")
        self._validate_positive_id(user_id, "User ID")

        assessment = self._assessment_repository.get_assessment_by_id(assessment_id)
        if assessment is None:
            raise AssessmentNotFoundError(
                f"Assessment with ID {assessment_id} was not found."
            )
        assessment.verify_ownership(user_id)
        return assessment

    def list_assessments_by_topic(self, topic_id: int, user_id: int) -> list[Assessment]:
        """List all assessments owned by a user for the specified topic."""
        self._validate_positive_id(topic_id, "Topic ID")
        self._validate_positive_id(user_id, "User ID")

        if self._topic_service is not None:
            self._topic_service.get_topic(topic_id, user_id=user_id)
        return self._assessment_repository.list_assessments_by_topic(topic_id, user_id)

    def list_assessments_by_user(self, user_id: int) -> list[Assessment]:
        """List all assessments owned by a user across topics."""
        self._validate_positive_id(user_id, "User ID")
        return self._assessment_repository.list_assessments_by_user(user_id)

    def delete_assessment(self, assessment_id: int, user_id: int) -> None:
        """Delete an assessment after enforcing ownership."""
        self.get_assessment(assessment_id, user_id=user_id)
        deleted = self._assessment_repository.delete_assessment(assessment_id)
        if not deleted:
            raise AssessmentNotFoundError(
                f"Assessment with ID {assessment_id} was not found."
            )

    def start_attempt(self, assessment_id: int, user_id: int) -> AssessmentAttempt:
        """Start a new in-progress attempt for an existing user-owned assessment."""
        assessment = self.get_assessment(assessment_id, user_id=user_id)
        attempt = AssessmentAttempt(
            assessment_id=assessment_id,
            user_id=user_id,
            answers=[],
            score=0,
            total_questions=assessment.total_questions,
            percentage=0.0,
            passed=False,
            status="in_progress",
            submitted_at=None,
        )
        return self._assessment_repository.add_attempt(attempt)

    def submit_attempt(
        self,
        attempt_id: int,
        user_id: int,
        answers: Sequence[tuple[int, int]],
    ) -> tuple[AssessmentAttempt, Assessment]:
        """Validate submitted answers, grade strictly server-side, and persist completion."""
        self._validate_positive_id(attempt_id, "Attempt ID")
        self._validate_positive_id(user_id, "User ID")

        attempt = self._assessment_repository.get_attempt_by_id(attempt_id)
        if attempt is None:
            raise AssessmentAttemptNotFoundError(
                f"Assessment attempt with ID {attempt_id} was not found."
            )
        attempt.verify_ownership(user_id)
        if attempt.status != "in_progress":
            raise InvalidAssessmentDataError(
                "Assessment attempt has already been submitted."
            )

        assessment = self.get_assessment(attempt.assessment_id, user_id=user_id)
        question_by_id = {
            q.id: q for q in assessment.questions if q.id is not None
        }
        if len(question_by_id) != len(assessment.questions):
            raise InvalidAssessmentDataError(
                "Assessment questions must be persisted before attempt submission."
            )

        submitted_map: dict[int, int] = {}
        for question_id, selected_option_index in answers:
            if isinstance(question_id, bool) or question_id <= 0:
                raise InvalidAssessmentDataError("Each answer must reference a positive question_id.")
            if question_id in submitted_map:
                raise InvalidAssessmentDataError(
                    f"Duplicate answer submitted for question ID {question_id}."
                )
            if question_id not in question_by_id:
                raise InvalidAssessmentDataError(
                    f"Question ID {question_id} does not belong to assessment {assessment.id}."
                )
            submitted_map[question_id] = selected_option_index

        if set(submitted_map.keys()) != set(question_by_id.keys()):
            raise InvalidAssessmentDataError(
                "All assessment questions must be answered before submission."
            )

        evaluated_answers: list[AttemptAnswer] = []
        for q in sorted(assessment.questions, key=lambda item: (item.order_index, item.id or 0)):
            assert q.id is not None
            selected = submitted_map[q.id]
            is_correct = q.is_correct_answer(selected)
            evaluated_answers.append(
                AttemptAnswer(
                    question_id=q.id,
                    selected_option_index=selected,
                    is_correct=is_correct,
                )
            )

        attempt.submit(evaluated_answers, total_questions=assessment.total_questions)
        updated_attempt = self._assessment_repository.update_attempt(attempt)
        return updated_attempt, assessment

    def get_attempt_result(
        self, attempt_id: int, user_id: int
    ) -> tuple[AssessmentAttempt, Assessment]:
        """Retrieve an attempt and its parent assessment after enforcing ownership."""
        self._validate_positive_id(attempt_id, "Attempt ID")
        self._validate_positive_id(user_id, "User ID")

        attempt = self._assessment_repository.get_attempt_by_id(attempt_id)
        if attempt is None:
            raise AssessmentAttemptNotFoundError(
                f"Assessment attempt with ID {attempt_id} was not found."
            )
        attempt.verify_ownership(user_id)
        assessment = self.get_assessment(attempt.assessment_id, user_id=user_id)
        return attempt, assessment

    def list_attempts(
        self, assessment_id: int, user_id: int
    ) -> list[AssessmentAttempt]:
        """List all attempts by the owning user for a given assessment."""
        self.get_assessment(assessment_id, user_id=user_id)
        return self._assessment_repository.list_attempts_by_assessment(
            assessment_id, user_id
        )

    def get_assessment_library(
        self, user_id: int
    ) -> tuple[list[AssessmentLibraryEntry], list[AssessmentRecentAttemptEntry]]:
        """Build enriched assessment library rows and sorted completed attempts in one pass."""
        self._validate_positive_id(user_id, "User ID")
        assessments = self._assessment_repository.list_assessments_by_user(user_id)
        if not assessments:
            return [], []

        journey_cache: dict[int, Journey | None] = {}
        section_cache: dict[int, Section | None] = {}
        topic_cache: dict[int, Topic | None] = {}

        if self._journey_service is not None:
            for listed_journey in self._journey_service.list_journeys(user_id=user_id):
                if listed_journey.id is not None:
                    journey_cache[listed_journey.id] = listed_journey

        library_entries: list[AssessmentLibraryEntry] = []
        recent_attempts: list[AssessmentRecentAttemptEntry] = []

        for assessment in assessments:
            topic_id = assessment.topic_id
            topic: Topic | None = topic_cache.get(topic_id)
            if topic_id not in topic_cache:
                if self._topic_service is not None:
                    try:
                        topic = self._topic_service.get_topic(topic_id, user_id=user_id)
                    except (TopicNotFoundError, SectionNotFoundError, JourneyNotFoundError, AccessDeniedError):
                        topic = None
                topic_cache[topic_id] = topic

            if self._topic_service is not None and topic is None:
                # Skip dangling assessments whose underlying topic was removed.
                continue

            section: Section | None = None
            journey: Journey | None = None
            if topic is not None:
                if topic.section_id not in section_cache:
                    if self._section_service is not None:
                        try:
                            section = self._section_service.get_section(
                                topic.section_id, user_id=user_id
                            )
                        except (SectionNotFoundError, JourneyNotFoundError, AccessDeniedError):
                            section = None
                    section_cache[topic.section_id] = section
                else:
                    section = section_cache[topic.section_id]

            if section is not None:
                if section.journey_id not in journey_cache:
                    if self._journey_service is not None:
                        try:
                            journey = self._journey_service.get_journey(
                                section.journey_id, user_id=user_id
                            )
                        except (JourneyNotFoundError, AccessDeniedError):
                            journey = None
                    journey_cache[section.journey_id] = journey
                else:
                    journey = journey_cache[section.journey_id]

            topic_title = topic.title if topic else f"Topic #{topic_id}"
            section_id = section.id if section and section.id is not None else 0
            section_title = section.title if section else ""
            journey_id = journey.id if journey and journey.id is not None else 0
            journey_title = journey.title if journey else ""

            attempts = (
                self._assessment_repository.list_attempts_by_assessment(
                    assessment.id, user_id
                )
                if assessment.id is not None
                else []
            )
            completed = [att for att in attempts if att.status == "completed"]
            completed.sort(
                key=lambda att: (
                    att.submitted_at or att.created_at,
                    att.id or 0,
                ),
                reverse=True,
            )
            latest_completed = completed[0] if completed else None

            library_entries.append(
                AssessmentLibraryEntry(
                    assessment=assessment,
                    topic_title=topic_title,
                    section_id=section_id,
                    section_title=section_title,
                    journey_id=journey_id,
                    journey_title=journey_title,
                    completed_attempts_count=len(completed),
                    latest_attempt=latest_completed,
                )
            )

            for att in completed:
                recent_attempts.append(
                    AssessmentRecentAttemptEntry(
                        attempt=att,
                        assessment_title=assessment.title,
                        topic_id=topic_id,
                        topic_title=topic_title,
                        section_title=section_title,
                        journey_id=journey_id,
                        journey_title=journey_title,
                    )
                )

        recent_attempts.sort(
            key=lambda entry: (
                entry.attempt.submitted_at or entry.attempt.created_at or datetime.min.replace(tzinfo=timezone.utc),
                entry.attempt.id or 0,
            ),
            reverse=True,
        )
        return library_entries, recent_attempts
