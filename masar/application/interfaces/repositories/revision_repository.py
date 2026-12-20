"""Revision repository abstraction."""

from abc import ABC, abstractmethod
from datetime import datetime

from masar.domain.models.revision import Flashcard, ReviewRecord, RevisionSchedule
from masar.domain.models.revision_session import RevisionSession


class RevisionRepository(ABC):
    """Abstract repository for revision schedules, review history, and flashcards.

    Every list/lookup-by-target method is scoped by ``user_id`` so that two users
    reviewing the same learning content never see or affect each other's data.
    """

    @abstractmethod
    def add_schedule(self, schedule: RevisionSchedule) -> RevisionSchedule:
        """Persist a new schedule; raise DuplicateRevisionScheduleError for a repeated target."""

    @abstractmethod
    def get_schedule_by_id(self, schedule_id: int) -> RevisionSchedule | None:
        """Retrieve a schedule by unique identifier."""

    @abstractmethod
    def get_schedule_for_target(
        self, user_id: int, target_type: str, target_id: int
    ) -> RevisionSchedule | None:
        """Retrieve the user's schedule for a topic or section target."""

    @abstractmethod
    def list_schedules_by_user(self, user_id: int) -> list[RevisionSchedule]:
        """List all schedules owned by a user."""

    @abstractmethod
    def list_schedules_by_journey(
        self, journey_id: int, user_id: int
    ) -> list[RevisionSchedule]:
        """List a user's schedules within one journey."""

    @abstractmethod
    def list_due_schedules(
        self, user_id: int, as_of: datetime | None = None
    ) -> list[RevisionSchedule]:
        """List a user's schedules whose next review date is on or before ``as_of``."""

    @abstractmethod
    def list_all_due_schedules(
        self, as_of: datetime | None = None
    ) -> list[RevisionSchedule]:
        """List all due schedules across users for background notification detection."""

    @abstractmethod
    def update_schedule(self, schedule: RevisionSchedule) -> RevisionSchedule:
        """Persist changes to scheduling state of an existing schedule."""

    @abstractmethod
    def delete_schedule(self, schedule_id: int) -> bool:
        """Delete a schedule and cascade its review records and flashcards."""

    @abstractmethod
    def add_review_record(self, record: ReviewRecord) -> ReviewRecord:
        """Append a review record. History is never overwritten."""

    @abstractmethod
    def list_review_records(self, schedule_id: int, user_id: int) -> list[ReviewRecord]:
        """List a user's review history for a schedule, newest first."""

    @abstractmethod
    def add_flashcard(self, flashcard: Flashcard) -> Flashcard:
        """Persist a generated flashcard attached to a schedule."""

    @abstractmethod
    def replace_flashcards(
        self, schedule_id: int, user_id: int, flashcards: list[Flashcard]
    ) -> list[Flashcard]:
        """Replace all existing flashcards for a schedule/user atomically."""

    @abstractmethod
    def list_flashcards(self, schedule_id: int, user_id: int) -> list[Flashcard]:
        """List a user's flashcards for a schedule, oldest first."""

    def list_flashcard_counts_by_schedule_ids(
        self, schedule_ids: list[int], user_id: int
    ) -> dict[int, int]:
        """Return a mapping of schedule_id -> flashcard count for a user."""
        return {
            sid: len(self.list_flashcards(sid, user_id))
            for sid in dict.fromkeys(schedule_ids)
        }

    @abstractmethod
    def delete_flashcard(self, flashcard_id: int, user_id: int) -> bool:
        """Delete one of the user's flashcards."""

    @abstractmethod
    def add_session(self, session: RevisionSession) -> RevisionSession:
        """Persist a new revision session."""

    @abstractmethod
    def get_session_by_id(self, session_id: int) -> RevisionSession | None:
        """Retrieve a revision session by unique identifier."""

    @abstractmethod
    def get_active_session_for_schedule(
        self, schedule_id: int, user_id: int
    ) -> RevisionSession | None:
        """Retrieve an in-progress revision session for a schedule/user, if any."""

    @abstractmethod
    def update_session(self, session: RevisionSession) -> RevisionSession:
        """Persist changes to an existing revision session."""

    @abstractmethod
    def list_sessions_by_schedule(
        self, schedule_id: int, user_id: int
    ) -> list[RevisionSession]:
        """List revision sessions for a schedule/user, newest first."""
