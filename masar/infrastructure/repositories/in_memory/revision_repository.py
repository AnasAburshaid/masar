"""In-memory repository implementation for revision schedules, reviews, and flashcards."""

from dataclasses import replace
from datetime import datetime, timezone

from masar.application.interfaces.repositories.revision_repository import RevisionRepository
from masar.domain.exceptions.revision import (
    DuplicateRevisionScheduleError,
    RevisionScheduleNotFoundError,
    RevisionSessionNotFoundError,
)
from masar.domain.models.revision import Flashcard, ReviewRecord, RevisionSchedule
from masar.domain.models.revision_session import RevisionSession


class InMemoryRevisionRepository(RevisionRepository):
    """In-memory storage adapter for revision data."""

    def __init__(self) -> None:
        self._schedules: dict[int, RevisionSchedule] = {}
        self._records: dict[int, ReviewRecord] = {}
        self._flashcards: dict[int, Flashcard] = {}
        self._sessions: dict[int, RevisionSession] = {}
        self._next_schedule_id = 1
        self._next_record_id = 1
        self._next_flashcard_id = 1
        self._next_session_id = 1

    def _find_target(
        self, user_id: int, target_type: str, target_id: int
    ) -> RevisionSchedule | None:
        for item in self._schedules.values():
            if (
                item.user_id == user_id
                and item.target_type == target_type
                and item.target_id == target_id
            ):
                return item
        return None

    def add_schedule(self, schedule: RevisionSchedule) -> RevisionSchedule:
        if self._find_target(schedule.user_id, schedule.target_type, schedule.target_id):
            raise DuplicateRevisionScheduleError(
                "A revision schedule already exists for this target."
            )
        stored = replace(schedule)
        if stored.id is None:
            stored.id = self._next_schedule_id
        self._next_schedule_id = max(self._next_schedule_id, stored.id + 1)
        self._schedules[stored.id] = stored
        return replace(stored)

    def get_schedule_by_id(self, schedule_id: int) -> RevisionSchedule | None:
        item = self._schedules.get(schedule_id)
        return replace(item) if item else None

    def get_schedule_for_target(
        self, user_id: int, target_type: str, target_id: int
    ) -> RevisionSchedule | None:
        item = self._find_target(user_id, target_type, target_id)
        return replace(item) if item else None

    def list_schedules_by_user(self, user_id: int) -> list[RevisionSchedule]:
        items = [replace(s) for s in self._schedules.values() if s.user_id == user_id]
        items.sort(key=lambda s: (s.next_review_at, s.id or 0))
        return items

    def list_schedules_by_journey(
        self, journey_id: int, user_id: int
    ) -> list[RevisionSchedule]:
        items = [
            replace(s)
            for s in self._schedules.values()
            if s.user_id == user_id and s.journey_id == journey_id
        ]
        items.sort(key=lambda s: (s.next_review_at, s.id or 0))
        return items

    def list_due_schedules(
        self, user_id: int, as_of: datetime | None = None
    ) -> list[RevisionSchedule]:
        reference = as_of or datetime.now(timezone.utc)
        return [s for s in self.list_schedules_by_user(user_id) if s.is_due(reference)]

    def list_all_due_schedules(
        self, as_of: datetime | None = None
    ) -> list[RevisionSchedule]:
        reference = as_of or datetime.now(timezone.utc)
        items = [replace(s) for s in self._schedules.values() if s.is_due(reference)]
        items.sort(key=lambda s: (s.next_review_at, s.id or 0))
        return items

    def update_schedule(self, schedule: RevisionSchedule) -> RevisionSchedule:
        if schedule.id is None or schedule.id not in self._schedules:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {schedule.id} was not found."
            )
        stored = replace(schedule)
        stored.updated_at = datetime.now(timezone.utc)
        self._schedules[schedule.id] = stored
        return replace(stored)

    def delete_schedule(self, schedule_id: int) -> bool:
        if schedule_id not in self._schedules:
            return False
        del self._schedules[schedule_id]
        self._records = {k: v for k, v in self._records.items() if v.schedule_id != schedule_id}
        self._flashcards = {
            k: v for k, v in self._flashcards.items() if v.schedule_id != schedule_id
        }
        self._sessions = {
            k: v for k, v in self._sessions.items() if v.schedule_id != schedule_id
        }
        return True

    def add_review_record(self, record: ReviewRecord) -> ReviewRecord:
        if record.schedule_id not in self._schedules:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {record.schedule_id} was not found."
            )
        stored = replace(record)
        stored.id = self._next_record_id
        self._next_record_id += 1
        self._records[stored.id] = stored
        return replace(stored)

    def list_review_records(self, schedule_id: int, user_id: int) -> list[ReviewRecord]:
        items = [
            replace(r)
            for r in self._records.values()
            if r.schedule_id == schedule_id and r.user_id == user_id
        ]
        items.sort(key=lambda r: (r.reviewed_at, r.id or 0), reverse=True)
        return items

    def add_flashcard(self, flashcard: Flashcard) -> Flashcard:
        if flashcard.schedule_id not in self._schedules:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {flashcard.schedule_id} was not found."
            )
        stored = replace(flashcard)
        stored.id = self._next_flashcard_id
        self._next_flashcard_id += 1
        self._flashcards[stored.id] = stored
        return replace(stored)

    def replace_flashcards(
        self, schedule_id: int, user_id: int, flashcards: list[Flashcard]
    ) -> list[Flashcard]:
        if schedule_id not in self._schedules:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {schedule_id} was not found."
            )
        self._flashcards = {
            k: v
            for k, v in self._flashcards.items()
            if not (v.schedule_id == schedule_id and v.user_id == user_id)
        }
        saved: list[Flashcard] = []
        for card in flashcards:
            stored = replace(card, schedule_id=schedule_id, user_id=user_id)
            stored.id = self._next_flashcard_id
            self._next_flashcard_id += 1
            self._flashcards[stored.id] = stored
            saved.append(replace(stored))
        return saved

    def list_flashcards(self, schedule_id: int, user_id: int) -> list[Flashcard]:
        items = [
            replace(f)
            for f in self._flashcards.values()
            if f.schedule_id == schedule_id and f.user_id == user_id
        ]
        items.sort(key=lambda f: (f.created_at, f.id or 0))
        return items

    def delete_flashcard(self, flashcard_id: int, user_id: int) -> bool:
        card = self._flashcards.get(flashcard_id)
        if card is None or card.user_id != user_id:
            return False
        del self._flashcards[flashcard_id]
        return True

    @staticmethod
    def _clone_session(s: RevisionSession) -> RevisionSession:
        return replace(s, flashcard_ratings=dict(s.flashcard_ratings))

    def add_session(self, session: RevisionSession) -> RevisionSession:
        if session.schedule_id not in self._schedules:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {session.schedule_id} was not found."
            )
        stored = self._clone_session(session)
        stored.id = self._next_session_id
        self._next_session_id += 1
        self._sessions[stored.id] = stored
        return self._clone_session(stored)

    def get_session_by_id(self, session_id: int) -> RevisionSession | None:
        item = self._sessions.get(session_id)
        return self._clone_session(item) if item else None

    def get_active_session_for_schedule(
        self, schedule_id: int, user_id: int
    ) -> RevisionSession | None:
        matches = [
            self._clone_session(s)
            for s in self._sessions.values()
            if s.schedule_id == schedule_id and s.user_id == user_id and s.status == "in_progress"
        ]
        if not matches:
            return None
        matches.sort(key=lambda s: (s.started_at, s.id or 0), reverse=True)
        return matches[0]

    def update_session(self, session: RevisionSession) -> RevisionSession:
        if session.id is None or session.id not in self._sessions:
            raise RevisionSessionNotFoundError(
                f"Revision session with ID {session.id} was not found."
            )
        stored = self._clone_session(session)
        self._sessions[session.id] = stored
        return self._clone_session(stored)

    def list_sessions_by_schedule(
        self, schedule_id: int, user_id: int
    ) -> list[RevisionSession]:
        items = [
            self._clone_session(s)
            for s in self._sessions.values()
            if s.schedule_id == schedule_id and s.user_id == user_id
        ]
        items.sort(key=lambda s: (s.started_at, s.id or 0), reverse=True)
        return items
