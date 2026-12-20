"""Application service managing revision sessions, flashcard ratings, quiz submissions, and due summaries."""

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Sequence

from masar.application.interfaces.repositories.journey_repository import JourneyRepository
from masar.application.interfaces.repositories.revision_repository import RevisionRepository
from masar.application.interfaces.repositories.section_repository import SectionRepository
from masar.application.interfaces.repositories.topic_repository import TopicRepository
from masar.application.services.assessment_service import AssessmentService
from masar.application.services.notification_service import NotificationService
from masar.application.services.revision_generation_service import RevisionGenerationService
from masar.application.services.revision_service import RevisionService
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.exceptions.revision import (
    InvalidRevisionDataError,
    RevisionScheduleNotFoundError,
    RevisionSessionNotFoundError,
)
from masar.domain.models.assessment import Assessment, AssessmentAttempt
from masar.domain.models.journey import Journey
from masar.domain.models.revision import (
    TARGET_TYPE_TOPIC,
    ReviewRecord,
    RevisionSchedule,
)
from masar.domain.models.revision_session import RevisionSession
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic
from masar.domain.services.spaced_repetition import combine_review_signals


@dataclass(frozen=True)
class DueRevisionSummary:
    """Enriched due schedule metadata without exposing future review dates."""

    schedule: RevisionSchedule
    target_title: str
    section_title: str | None
    journey_title: str
    has_flashcards: bool
    has_quiz: bool


class RevisionSessionService:
    """Orchestrates interactive revision sessions combining flashcards and MCQ quizzes."""

    def __init__(
        self,
        revision_repository: RevisionRepository,
        revision_service: RevisionService,
        revision_generation_service: RevisionGenerationService,
        assessment_service: AssessmentService,
        topic_repository: TopicRepository,
        section_repository: SectionRepository,
        journey_repository: JourneyRepository,
        notification_service: NotificationService | None = None,
    ) -> None:
        self._revision_repo = revision_repository
        self._revision_service = revision_service
        self._rev_gen_service = revision_generation_service
        self._assessment_service = assessment_service
        self._topic_repo = topic_repository
        self._section_repo = section_repository
        self._journey_repo = journey_repository
        self._notification_service = notification_service

    @staticmethod
    def _validate_positive_id(value: int, label: str) -> None:
        if isinstance(value, bool) or value <= 0:
            raise InvalidIdError(f"{label} must be a positive integer.")

    def list_due_items_enriched(
        self,
        user_id: int,
        *,
        as_of: datetime | None = None,
        journey_id: int | None = None,
    ) -> list[DueRevisionSummary]:
        """List currently due schedules enriched with target titles for display."""
        due_schedules = self._revision_service.list_due_revisions(
            user_id, as_of=as_of, journey_id=journey_id
        )
        if not due_schedules:
            return []

        journey_ids = list(dict.fromkeys(s.journey_id for s in due_schedules))
        topic_ids = list(
            dict.fromkeys(
                s.target_id for s in due_schedules if s.target_type == TARGET_TYPE_TOPIC
            )
        )
        section_ids = [
            s.target_id for s in due_schedules if s.target_type != TARGET_TYPE_TOPIC
        ]

        journey_cache = {
            j.id: j for j in self._journey_repo.get_by_ids(journey_ids) if j.id is not None
        }
        topic_cache = {
            t.id: t for t in self._topic_repo.get_by_ids(topic_ids) if t.id is not None
        }
        all_section_ids = list(
            dict.fromkeys(section_ids + [t.section_id for t in topic_cache.values()])
        )
        section_cache = {
            sec.id: sec
            for sec in self._section_repo.get_by_ids(all_section_ids)
            if sec.id is not None
        }
        schedule_ids = [s.id for s in due_schedules if s.id is not None]
        flashcard_counts = (
            self._revision_repo.list_flashcard_counts_by_schedule_ids(schedule_ids, user_id)
            if schedule_ids
            else {}
        )

        summaries: list[DueRevisionSummary] = []
        for schedule in due_schedules:
            journey = journey_cache.get(schedule.journey_id)
            journey_title = journey.title if journey else ""
            section_title: str | None = None
            target_title = ""

            if schedule.target_type == TARGET_TYPE_TOPIC:
                topic = topic_cache.get(schedule.target_id)
                target_title = topic.title if topic else f"Topic #{schedule.target_id}"
                if topic is not None:
                    sec = section_cache.get(topic.section_id)
                    section_title = sec.title if sec else None
            else:
                sec = section_cache.get(schedule.target_id)
                target_title = sec.title if sec else f"Section #{schedule.target_id}"

            card_count = flashcard_counts.get(schedule.id, 0) if schedule.id is not None else 0
            summaries.append(
                DueRevisionSummary(
                    schedule=schedule,
                    target_title=target_title,
                    section_title=section_title,
                    journey_title=journey_title,
                    has_flashcards=card_count > 0,
                    has_quiz=schedule.revision_assessment_id is not None,
                )
            )
        return summaries

    def start_session(
        self,
        user_id: int,
        target_type: str,
        target_id: int,
    ) -> tuple[RevisionSession, RevisionSchedule]:
        """Start (or resume) an in-progress revision session for an eligible/scheduled target."""
        self._validate_positive_id(user_id, "User ID")
        schedule = self._revision_service.ensure_schedule_for_target(
            user_id, target_type, target_id
        )
        assert schedule.id is not None
        active = self._revision_repo.get_active_session_for_schedule(schedule.id, user_id)
        if active is not None:
            return active, schedule

        session = RevisionSession(
            schedule_id=schedule.id,
            user_id=user_id,
            status="in_progress",
        )
        return self._revision_repo.add_session(session), schedule

    def get_session(
        self, session_id: int, user_id: int
    ) -> tuple[RevisionSession, RevisionSchedule]:
        """Retrieve a revision session and its schedule after enforcing ownership."""
        self._validate_positive_id(session_id, "Revision session ID")
        self._validate_positive_id(user_id, "User ID")
        session = self._revision_repo.get_session_by_id(session_id)
        if session is None:
            raise RevisionSessionNotFoundError(
                f"Revision session with ID {session_id} was not found."
            )
        session.verify_ownership(user_id)
        schedule = self._revision_repo.get_schedule_by_id(session.schedule_id)
        if schedule is None:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {session.schedule_id} was not found."
            )
        schedule.verify_ownership(user_id)
        return session, schedule

    def submit_flashcard_ratings(
        self,
        session_id: int,
        user_id: int,
        ratings: Sequence[tuple[int, str]],
    ) -> tuple[RevisionSession, RevisionSchedule]:
        """Record flashcard recall ratings inside an active revision session."""
        session, schedule = self.get_session(session_id, user_id)
        if session.status != "in_progress":
            raise InvalidRevisionDataError(
                "Cannot submit flashcard ratings for an already completed session."
            )
        assert schedule.id is not None
        owned_cards = {
            c.id: c
            for c in self._revision_repo.list_flashcards(schedule.id, user_id)
            if c.id is not None
        }
        for card_id, outcome in ratings:
            if card_id not in owned_cards:
                raise InvalidRevisionDataError(
                    f"Flashcard ID {card_id} does not belong to this revision session's target."
                )
            session.rate_flashcard(card_id, outcome)
        updated = self._revision_repo.update_session(session)
        return updated, schedule

    def submit_session_quiz(
        self,
        session_id: int,
        user_id: int,
        answers: Sequence[tuple[int, int]],
    ) -> tuple[AssessmentAttempt, Assessment, RevisionSession, RevisionSchedule]:
        """Grade the revision MCQ quiz server-side and link its attempt to the active session."""
        session, schedule = self.get_session(session_id, user_id)
        if session.status != "in_progress":
            raise InvalidRevisionDataError(
                "Cannot submit a revision quiz for an already completed session."
            )
        quiz = self._rev_gen_service.get_revision_quiz(
            user_id, schedule.target_type, schedule.target_id
        )
        if quiz is None or quiz.id is None:
            raise InvalidRevisionDataError(
                "No revision MCQ quiz exists yet for this revision target. Generate a quiz first."
            )
        attempt = self._assessment_service.start_attempt(quiz.id, user_id)
        assert attempt.id is not None
        graded_attempt, graded_quiz = self._assessment_service.submit_attempt(
            attempt.id, user_id, answers
        )
        session.attach_attempt(graded_attempt.id or attempt.id, graded_attempt.percentage)
        updated_session = self._revision_repo.update_session(session)
        return graded_attempt, graded_quiz, updated_session, schedule

    def complete_session(
        self,
        session_id: int,
        user_id: int,
        *,
        explicit_outcome: str | None = None,
        completed_at: datetime | None = None,
    ) -> tuple[RevisionSession, RevisionSchedule, ReviewRecord]:
        """Complete an active session, update spaced repetition schedule, and clear due notifications."""
        session, schedule = self.get_session(session_id, user_id)
        if session.status != "in_progress":
            raise InvalidRevisionDataError("Revision session has already been completed.")

        now = completed_at or datetime.now(timezone.utc)
        outcome, effective_score = combine_review_signals(
            flashcard_outcomes=list(session.flashcard_ratings.values()),
            score_percentage=session.score_percentage,
            explicit_outcome=explicit_outcome,
        )

        updated_schedule, review_record = self._revision_service.record_review_by_schedule_id(
            schedule.id or 0,
            user_id,
            outcome,
            reviewed_at=now,
            score_percentage=effective_score,
            assessment_attempt_id=session.assessment_attempt_id,
        )
        session.complete(
            outcome,
            score_percentage=effective_score,
            completed_at=now,
        )
        saved_session = self._revision_repo.update_session(session)

        if self._notification_service is not None and updated_schedule.id is not None:
            self._notification_service.mark_schedule_due_notifications_read(
                user_id, updated_schedule.id, read_at=now
            )

        return saved_session, updated_schedule, review_record
