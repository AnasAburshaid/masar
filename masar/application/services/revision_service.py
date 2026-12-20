"""Application service orchestrating adaptive spaced repetition scheduling."""

from datetime import datetime, timezone

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.application.interfaces.repositories.journey_repository import JourneyRepository
from masar.application.interfaces.repositories.revision_repository import RevisionRepository
from masar.application.interfaces.repositories.section_repository import SectionRepository
from masar.application.interfaces.repositories.topic_repository import TopicRepository
from masar.domain.exceptions import (
    AccessDeniedError,
    JourneyNotFoundError,
    SectionNotFoundError,
    TopicNotFoundError,
)
from masar.domain.exceptions.assessment import AssessmentAttemptNotFoundError
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.exceptions.revision import (
    InvalidRevisionDataError,
    RevisionAccessDeniedError,
    RevisionScheduleNotFoundError,
)
from masar.domain.models.journey import Journey
from masar.domain.models.revision import (
    TARGET_TYPE_SECTION,
    TARGET_TYPE_TOPIC,
    ReviewRecord,
    RevisionSchedule,
)
from masar.domain.services.spaced_repetition import SpacedRepetitionEngine


class RevisionService:
    """Orchestrates revision eligibility, due detection, review submission, and history."""

    def __init__(
        self,
        revision_repository: RevisionRepository,
        topic_repository: TopicRepository,
        section_repository: SectionRepository,
        journey_repository: JourneyRepository,
        assessment_repository: AssessmentRepository | None = None,
        scheduler: SpacedRepetitionEngine | None = None,
    ) -> None:
        self._revision_repo = revision_repository
        self._topic_repo = topic_repository
        self._section_repo = section_repository
        self._journey_repo = journey_repository
        self._assessment_repo = assessment_repository
        self._scheduler = scheduler or SpacedRepetitionEngine()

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

    def _resolve_target_context(
        self,
        target_type: str,
        target_id: int,
        user_id: int | None,
    ) -> tuple[Journey, int | None]:
        """Resolve parent journey and verify ownership for a topic or section target."""
        clean_type = self._normalize_target_type(target_type)
        self._validate_positive_id(target_id, f"{clean_type.title()} ID")

        if clean_type == TARGET_TYPE_TOPIC:
            topic = self._topic_repo.get_by_id(target_id)
            if topic is None:
                raise TopicNotFoundError(f"Topic with ID {target_id} was not found.")
            section = self._section_repo.get_by_id(topic.section_id)
            if section is None:
                raise SectionNotFoundError(f"Section with ID {topic.section_id} was not found.")
            journey_id = section.journey_id
        else:
            section = self._section_repo.get_by_id(target_id)
            if section is None:
                raise SectionNotFoundError(f"Section with ID {target_id} was not found.")
            journey_id = section.journey_id

        journey = self._journey_repo.get_by_id(journey_id)
        if journey is None:
            raise JourneyNotFoundError(f"Journey with ID {journey_id} was not found.")

        if user_id is not None:
            self._validate_positive_id(user_id, "User ID")
            if journey.user_id is not None and journey.user_id != user_id:
                raise RevisionAccessDeniedError(
                    "Access denied: this revision target belongs to another user."
                )

        effective_user_id = user_id if user_id is not None else journey.user_id
        return journey, effective_user_id

    def _latest_topic_assessment_score(self, topic_id: int, user_id: int) -> float | None:
        if self._assessment_repo is None:
            return None
        assessments = self._assessment_repo.list_assessments_by_topic(topic_id, user_id)
        latest_at: datetime | None = None
        latest_score: float | None = None
        for assessment in assessments:
            if assessment.id is None:
                continue
            attempts = self._assessment_repo.list_attempts_by_assessment(assessment.id, user_id)
            for attempt in attempts:
                if attempt.status != "completed" or attempt.submitted_at is None:
                    continue
                if latest_at is None or attempt.submitted_at > latest_at:
                    latest_at = attempt.submitted_at
                    latest_score = attempt.percentage
        return latest_score

    def _section_assessment_score(self, section_id: int, user_id: int) -> float | None:
        if self._assessment_repo is None:
            return None
        topics = self._topic_repo.get_by_section_id(section_id)
        topic_ids = [t.id for t in topics if t.id is not None]
        if not topic_ids:
            return None
        assessments = self._assessment_repo.list_assessments_by_topics(topic_ids, user_id)
        assessment_ids = [a.id for a in assessments if a.id is not None]
        if not assessment_ids:
            return None
        topic_by_assess = {a.id: a.topic_id for a in assessments if a.id is not None}
        attempts = self._assessment_repo.list_attempts_by_assessments(assessment_ids, user_id)

        latest_by_topic: dict[int, tuple[datetime, float]] = {}
        for attempt in attempts:
            if attempt.status != "completed" or attempt.submitted_at is None:
                continue
            tid = topic_by_assess.get(attempt.assessment_id)
            if tid is None:
                continue
            prev = latest_by_topic.get(tid)
            if prev is None or attempt.submitted_at > prev[0]:
                latest_by_topic[tid] = (attempt.submitted_at, attempt.percentage)

        if not latest_by_topic:
            return None
        scores = [pair[1] for pair in latest_by_topic.values()]
        return round(sum(scores) / len(scores), 2)

    def _is_section_complete(self, section_id: int) -> bool:
        topics = self._topic_repo.get_by_section_id(section_id)
        return len(topics) > 0 and all(t.is_completed for t in topics)

    def _delete_if_unreviewed(self, schedule: RevisionSchedule, user_id: int) -> None:
        if schedule.id is None:
            return
        if schedule.last_reviewed_at is not None or schedule.repetitions > 0 or schedule.lapses > 0:
            return
        if self._revision_repo.list_review_records(schedule.id, user_id):
            return
        self._revision_repo.delete_schedule(schedule.id)

    def sync_topic_completion(
        self,
        topic_id: int,
        user_id: int | None,
        is_completed: bool,
        *,
        eligible_at: datetime | None = None,
    ) -> tuple[RevisionSchedule | None, RevisionSchedule | None]:
        """Synchronize topic and parent section schedules when topic completion changes."""
        topic = self._topic_repo.get_by_id(topic_id)
        if topic is None:
            raise TopicNotFoundError(f"Topic with ID {topic_id} was not found.")
        journey, effective_user_id = self._resolve_target_context(
            TARGET_TYPE_TOPIC, topic_id, user_id
        )
        if effective_user_id is None or journey.id is None:
            return None, None

        now = eligible_at or datetime.now(timezone.utc)
        topic_schedule = self._revision_repo.get_schedule_for_target(
            effective_user_id, TARGET_TYPE_TOPIC, topic_id
        )

        if is_completed:
            if topic_schedule is None:
                score = self._latest_topic_assessment_score(topic_id, effective_user_id)
                topic_schedule = self._revision_repo.add_schedule(
                    self._scheduler.create_initial_schedule(
                        user_id=effective_user_id,
                        journey_id=journey.id,
                        target_type=TARGET_TYPE_TOPIC,
                        target_id=topic_id,
                        eligible_at=now,
                        initial_score_percentage=score,
                    )
                )
        elif topic_schedule is not None:
            self._delete_if_unreviewed(topic_schedule, effective_user_id)
            topic_schedule = self._revision_repo.get_schedule_for_target(
                effective_user_id, TARGET_TYPE_TOPIC, topic_id
            )

        section_schedule = self.sync_section_completion(
            topic.section_id, effective_user_id, eligible_at=now
        )
        return topic_schedule, section_schedule

    def sync_section_completion(
        self,
        section_id: int,
        user_id: int | None,
        *,
        eligible_at: datetime | None = None,
    ) -> RevisionSchedule | None:
        """Create initial section schedule when all its topics are completed, or prune unreviewed."""
        journey, effective_user_id = self._resolve_target_context(
            TARGET_TYPE_SECTION, section_id, user_id
        )
        if effective_user_id is None or journey.id is None:
            return None

        existing = self._revision_repo.get_schedule_for_target(
            effective_user_id, TARGET_TYPE_SECTION, section_id
        )
        if self._is_section_complete(section_id):
            if existing is not None:
                return existing
            now = eligible_at or datetime.now(timezone.utc)
            score = self._section_assessment_score(section_id, effective_user_id)
            return self._revision_repo.add_schedule(
                self._scheduler.create_initial_schedule(
                    user_id=effective_user_id,
                    journey_id=journey.id,
                    target_type=TARGET_TYPE_SECTION,
                    target_id=section_id,
                    eligible_at=now,
                    initial_score_percentage=score,
                )
            )
        if existing is not None:
            self._delete_if_unreviewed(existing, effective_user_id)
            return self._revision_repo.get_schedule_for_target(
                effective_user_id, TARGET_TYPE_SECTION, section_id
            )
        return None

    def handle_topic_deleted(
        self,
        topic_id: int,
        section_id: int,
        user_id: int | None,
    ) -> None:
        """Clean up schedules for a deleted topic and re-evaluate parent section completion."""
        section = self._section_repo.get_by_id(section_id)
        if section is None:
            return
        journey = self._journey_repo.get_by_id(section.journey_id)
        if journey is None:
            return
        effective_user_id = user_id if user_id is not None else journey.user_id
        if effective_user_id is None:
            return

        existing_topic = self._revision_repo.get_schedule_for_target(
            effective_user_id, TARGET_TYPE_TOPIC, topic_id
        )
        if existing_topic is not None and existing_topic.id is not None:
            self._revision_repo.delete_schedule(existing_topic.id)

        self.sync_section_completion(section_id, effective_user_id)

    def ensure_schedule_for_target(
        self,
        user_id: int,
        target_type: str,
        target_id: int,
        *,
        eligible_at: datetime | None = None,
    ) -> RevisionSchedule:
        """Ensure an eligible (completed) topic or section has a user-owned schedule."""
        self._validate_positive_id(user_id, "User ID")
        clean_type = self._normalize_target_type(target_type)
        journey, _ = self._resolve_target_context(clean_type, target_id, user_id)
        assert journey.id is not None

        if clean_type == TARGET_TYPE_TOPIC:
            topic = self._topic_repo.get_by_id(target_id)
            assert topic is not None
            if not topic.is_completed:
                raise InvalidRevisionDataError(
                    "Topic must be completed before it can enter revision scheduling."
                )
        else:
            if not self._is_section_complete(target_id):
                raise InvalidRevisionDataError(
                    "Section must have at least one topic and all topics completed before scheduling."
                )

        existing = self._revision_repo.get_schedule_for_target(user_id, clean_type, target_id)
        if existing is not None:
            return existing

        now = eligible_at or datetime.now(timezone.utc)
        score = (
            self._latest_topic_assessment_score(target_id, user_id)
            if clean_type == TARGET_TYPE_TOPIC
            else self._section_assessment_score(target_id, user_id)
        )
        return self._revision_repo.add_schedule(
            self._scheduler.create_initial_schedule(
                user_id=user_id,
                journey_id=journey.id,
                target_type=clean_type,
                target_id=target_id,
                eligible_at=now,
                initial_score_percentage=score,
            )
        )

    def _resolve_attempt_score(
        self,
        user_id: int,
        assessment_attempt_id: int | None,
        score_percentage: float | None,
    ) -> float | None:
        if assessment_attempt_id is None:
            return score_percentage
        self._validate_positive_id(assessment_attempt_id, "Assessment attempt ID")
        if self._assessment_repo is None:
            return score_percentage
        attempt = self._assessment_repo.get_attempt_by_id(assessment_attempt_id)
        if attempt is None:
            raise AssessmentAttemptNotFoundError(
                f"Assessment attempt with ID {assessment_attempt_id} was not found."
            )
        if attempt.user_id != user_id:
            raise RevisionAccessDeniedError(
                "Access denied: this assessment attempt belongs to another user."
            )
        if attempt.status != "completed":
            raise InvalidRevisionDataError(
                "Assessment attempt must be completed before recording a revision review."
            )
        return attempt.percentage if score_percentage is None else score_percentage

    def _apply_review(
        self,
        schedule: RevisionSchedule,
        user_id: int,
        outcome: str,
        *,
        reviewed_at: datetime | None = None,
        score_percentage: float | None = None,
        assessment_attempt_id: int | None = None,
    ) -> tuple[RevisionSchedule, ReviewRecord]:
        schedule.verify_ownership(user_id)
        if schedule.id is None:
            raise RevisionScheduleNotFoundError("Revision schedule must be persisted first.")

        resolved_score = self._resolve_attempt_score(
            user_id, assessment_attempt_id, score_percentage
        )
        history = self._revision_repo.list_review_records(schedule.id, user_id)
        decision = self._scheduler.schedule_review(
            schedule,
            outcome,
            reviewed_at=reviewed_at,
            score_percentage=resolved_score,
            history=history,
            assessment_attempt_id=assessment_attempt_id,
        )
        updated_schedule = self._revision_repo.update_schedule(decision.schedule)
        saved_record = self._revision_repo.add_review_record(decision.record)
        return updated_schedule, saved_record

    def record_review(
        self,
        user_id: int,
        target_type: str,
        target_id: int,
        outcome: str,
        *,
        reviewed_at: datetime | None = None,
        score_percentage: float | None = None,
        assessment_attempt_id: int | None = None,
    ) -> tuple[RevisionSchedule, ReviewRecord]:
        """Complete a review for a target, updating its schedule and appending review history."""
        self._validate_positive_id(user_id, "User ID")
        clean_type = self._normalize_target_type(target_type)
        self._resolve_target_context(clean_type, target_id, user_id)

        schedule = self._revision_repo.get_schedule_for_target(user_id, clean_type, target_id)
        if schedule is None:
            raise RevisionScheduleNotFoundError(
                f"No revision schedule found for {clean_type} {target_id}."
            )
        return self._apply_review(
            schedule,
            user_id,
            outcome,
            reviewed_at=reviewed_at,
            score_percentage=score_percentage,
            assessment_attempt_id=assessment_attempt_id,
        )

    def record_review_by_schedule_id(
        self,
        schedule_id: int,
        user_id: int,
        outcome: str,
        *,
        reviewed_at: datetime | None = None,
        score_percentage: float | None = None,
        assessment_attempt_id: int | None = None,
    ) -> tuple[RevisionSchedule, ReviewRecord]:
        """Complete a review by schedule ID after enforcing ownership."""
        self._validate_positive_id(schedule_id, "Revision schedule ID")
        self._validate_positive_id(user_id, "User ID")
        schedule = self._revision_repo.get_schedule_by_id(schedule_id)
        if schedule is None:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {schedule_id} was not found."
            )
        return self._apply_review(
            schedule,
            user_id,
            outcome,
            reviewed_at=reviewed_at,
            score_percentage=score_percentage,
            assessment_attempt_id=assessment_attempt_id,
        )

    def list_due_revisions(
        self,
        user_id: int,
        *,
        as_of: datetime | None = None,
        journey_id: int | None = None,
    ) -> list[RevisionSchedule]:
        """Return currently due schedules owned by ``user_id`` (never future ones)."""
        self._validate_positive_id(user_id, "User ID")
        if journey_id is not None:
            self._validate_positive_id(journey_id, "Journey ID")
            journey = self._journey_repo.get_by_id(journey_id)
            if journey is None:
                raise JourneyNotFoundError(f"Journey with ID {journey_id} was not found.")
            if journey.user_id is not None and journey.user_id != user_id:
                raise AccessDeniedError("You do not have permission to access this journey.")
            reference = as_of or datetime.now(timezone.utc)
            return [
                s
                for s in self._revision_repo.list_schedules_by_journey(journey_id, user_id)
                if s.is_due(reference)
            ]
        return self._revision_repo.list_due_schedules(user_id, as_of=as_of)

    def get_schedule_for_target(
        self, user_id: int, target_type: str, target_id: int
    ) -> RevisionSchedule | None:
        """Retrieve a user's schedule for a topic or section after verifying ownership."""
        self._validate_positive_id(user_id, "User ID")
        clean_type = self._normalize_target_type(target_type)
        self._resolve_target_context(clean_type, target_id, user_id)
        return self._revision_repo.get_schedule_for_target(user_id, clean_type, target_id)

    def get_review_history(
        self, user_id: int, target_type: str, target_id: int
    ) -> list[ReviewRecord]:
        """Retrieve a user's append-only review history for a topic or section target."""
        schedule = self.get_schedule_for_target(user_id, target_type, target_id)
        if schedule is None or schedule.id is None:
            return []
        return self._revision_repo.list_review_records(schedule.id, user_id)
