"""JSON repository implementation for revision schedules, reviews, and flashcards."""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from masar.application.interfaces.repositories.revision_repository import RevisionRepository
from masar.domain.exceptions.revision import (
    DuplicateRevisionScheduleError,
    RevisionScheduleNotFoundError,
    RevisionSessionNotFoundError,
)
from masar.domain.models.revision import Flashcard, ReviewRecord, RevisionSchedule
from masar.domain.models.revision_session import RevisionSession
from masar.infrastructure.storage.json_storage import JsonStorage

SCHEDULES_KEY = "revision_schedules"
RECORDS_KEY = "review_records"
FLASHCARDS_KEY = "flashcards"
SESSIONS_KEY = "revision_sessions"


def _dt(raw: Any) -> datetime:
    if isinstance(raw, str):
        try:
            return datetime.fromisoformat(raw)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


def _dt_or_none(raw: Any) -> datetime | None:
    return _dt(raw) if raw else None


class JsonRevisionRepository(RevisionRepository):
    """JSON file persistence adapter for revision data."""

    def __init__(self, storage: JsonStorage | str | Path | None = None) -> None:
        if isinstance(storage, JsonStorage):
            self._storage = storage
        elif storage is not None:
            self._storage = JsonStorage(storage)
        else:
            self._storage = JsonStorage("masar_data.json")

    @staticmethod
    def _schedule_to_dict(s: RevisionSchedule) -> dict[str, Any]:
        return {
            "id": s.id,
            "user_id": s.user_id,
            "journey_id": s.journey_id,
            "target_type": s.target_type,
            "target_id": s.target_id,
            "next_review_at": s.next_review_at.isoformat(),
            "state": s.state,
            "interval_days": s.interval_days,
            "ease_factor": s.ease_factor,
            "repetitions": s.repetitions,
            "lapses": s.lapses,
            "last_reviewed_at": s.last_reviewed_at.isoformat() if s.last_reviewed_at else None,
            "revision_assessment_id": s.revision_assessment_id,
            "created_at": s.created_at.isoformat(),
            "updated_at": s.updated_at.isoformat(),
        }

    @staticmethod
    def _schedule_from_dict(item: dict[str, Any]) -> RevisionSchedule:
        return RevisionSchedule(
            id=int(item["id"]),
            user_id=int(item["user_id"]),
            journey_id=int(item["journey_id"]),
            target_type=str(item["target_type"]),
            target_id=int(item["target_id"]),
            next_review_at=_dt(item.get("next_review_at")),
            state=str(item.get("state", "new")),
            interval_days=int(item.get("interval_days", 0)),
            ease_factor=float(item.get("ease_factor", 2.5)),
            repetitions=int(item.get("repetitions", 0)),
            lapses=int(item.get("lapses", 0)),
            last_reviewed_at=_dt_or_none(item.get("last_reviewed_at")),
            revision_assessment_id=(
                int(item["revision_assessment_id"])
                if item.get("revision_assessment_id") is not None
                else None
            ),
            created_at=_dt(item.get("created_at")),
            updated_at=_dt(item.get("updated_at")),
        )

    @staticmethod
    def _record_to_dict(r: ReviewRecord) -> dict[str, Any]:
        return {
            "id": r.id,
            "schedule_id": r.schedule_id,
            "user_id": r.user_id,
            "outcome": r.outcome,
            "scheduled_for": r.scheduled_for.isoformat(),
            "previous_state": r.previous_state,
            "new_state": r.new_state,
            "previous_interval_days": r.previous_interval_days,
            "new_interval_days": r.new_interval_days,
            "score_percentage": r.score_percentage,
            "assessment_attempt_id": r.assessment_attempt_id,
            "reviewed_at": r.reviewed_at.isoformat(),
        }

    @staticmethod
    def _record_from_dict(item: dict[str, Any]) -> ReviewRecord:
        score = item.get("score_percentage")
        attempt_id = item.get("assessment_attempt_id")
        return ReviewRecord(
            id=int(item["id"]),
            schedule_id=int(item["schedule_id"]),
            user_id=int(item["user_id"]),
            outcome=str(item["outcome"]),
            scheduled_for=_dt(item.get("scheduled_for")),
            previous_state=str(item.get("previous_state", "new")),
            new_state=str(item.get("new_state", "learning")),
            previous_interval_days=int(item.get("previous_interval_days", 0)),
            new_interval_days=int(item.get("new_interval_days", 0)),
            score_percentage=float(score) if score is not None else None,
            assessment_attempt_id=int(attempt_id) if attempt_id is not None else None,
            reviewed_at=_dt(item.get("reviewed_at")),
        )

    @staticmethod
    def _flashcard_to_dict(f: Flashcard) -> dict[str, Any]:
        return {
            "id": f.id,
            "schedule_id": f.schedule_id,
            "user_id": f.user_id,
            "topic_id": f.topic_id,
            "front": f.front,
            "back": f.back,
            "created_at": f.created_at.isoformat(),
        }

    @staticmethod
    def _flashcard_from_dict(item: dict[str, Any]) -> Flashcard:
        topic_id = item.get("topic_id")
        return Flashcard(
            id=int(item["id"]),
            schedule_id=int(item["schedule_id"]),
            user_id=int(item["user_id"]),
            topic_id=int(topic_id) if topic_id is not None else None,
            front=str(item["front"]),
            back=str(item["back"]),
            created_at=_dt(item.get("created_at")),
        )

    def add_schedule(self, schedule: RevisionSchedule) -> RevisionSchedule:
        data = self._storage.load()
        items = data.get(SCHEDULES_KEY, [])
        for item in items:
            if (
                item.get("user_id") == schedule.user_id
                and item.get("target_type") == schedule.target_type
                and item.get("target_id") == schedule.target_id
            ):
                raise DuplicateRevisionScheduleError(
                    "A revision schedule already exists for this target."
                )
        if schedule.id is None:
            schedule.id = max((int(i["id"]) for i in items), default=0) + 1
        items.append(self._schedule_to_dict(schedule))
        data[SCHEDULES_KEY] = items
        self._storage.save(data)
        return schedule

    def get_schedule_by_id(self, schedule_id: int) -> RevisionSchedule | None:
        matches = self._storage.filter_collection(
            SCHEDULES_KEY, lambda item: item.get("id") == schedule_id
        )
        return self._schedule_from_dict(matches[0]) if matches else None

    def get_schedule_for_target(
        self, user_id: int, target_type: str, target_id: int
    ) -> RevisionSchedule | None:
        matches = self._storage.filter_collection(
            SCHEDULES_KEY,
            lambda item: (
                item.get("user_id") == user_id
                and item.get("target_type") == target_type
                and item.get("target_id") == target_id
            ),
        )
        return self._schedule_from_dict(matches[0]) if matches else None

    def list_schedules_by_user(self, user_id: int) -> list[RevisionSchedule]:
        matches = self._storage.filter_collection(
            SCHEDULES_KEY, lambda i: i.get("user_id") == user_id
        )
        items = [self._schedule_from_dict(i) for i in matches]
        items.sort(key=lambda s: (s.next_review_at, s.id or 0))
        return items

    def list_schedules_by_journey(
        self, journey_id: int, user_id: int
    ) -> list[RevisionSchedule]:
        return [s for s in self.list_schedules_by_user(user_id) if s.journey_id == journey_id]

    def list_due_schedules(
        self, user_id: int, as_of: datetime | None = None
    ) -> list[RevisionSchedule]:
        reference = as_of or datetime.now(timezone.utc)
        return [s for s in self.list_schedules_by_user(user_id) if s.is_due(reference)]

    def list_all_due_schedules(
        self, as_of: datetime | None = None
    ) -> list[RevisionSchedule]:
        reference = as_of or datetime.now(timezone.utc)
        items = [
            self._schedule_from_dict(i)
            for i in self._storage.read_collection(SCHEDULES_KEY)
        ]
        due = [s for s in items if s.is_due(reference)]
        due.sort(key=lambda s: (s.next_review_at, s.id or 0))
        return due

    def update_schedule(self, schedule: RevisionSchedule) -> RevisionSchedule:
        data = self._storage.load()
        items = data.get(SCHEDULES_KEY, [])
        for idx, item in enumerate(items):
            if item.get("id") == schedule.id:
                schedule.updated_at = datetime.now(timezone.utc)
                items[idx] = self._schedule_to_dict(schedule)
                data[SCHEDULES_KEY] = items
                self._storage.save(data)
                return schedule
        raise RevisionScheduleNotFoundError(
            f"Revision schedule with ID {schedule.id} was not found."
        )

    def delete_schedule(self, schedule_id: int) -> bool:
        data = self._storage.load()
        items = data.get(SCHEDULES_KEY, [])
        remaining = [i for i in items if i.get("id") != schedule_id]
        if len(remaining) == len(items):
            return False
        data[SCHEDULES_KEY] = remaining
        data[RECORDS_KEY] = [
            r for r in data.get(RECORDS_KEY, []) if r.get("schedule_id") != schedule_id
        ]
        data[FLASHCARDS_KEY] = [
            f for f in data.get(FLASHCARDS_KEY, []) if f.get("schedule_id") != schedule_id
        ]
        data[SESSIONS_KEY] = [
            s for s in data.get(SESSIONS_KEY, []) if s.get("schedule_id") != schedule_id
        ]
        self._storage.save(data)
        return True

    def _require_schedule(self, data: dict[str, list[dict[str, Any]]], schedule_id: int) -> None:
        if not any(i.get("id") == schedule_id for i in data.get(SCHEDULES_KEY, [])):
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {schedule_id} was not found."
            )

    def add_review_record(self, record: ReviewRecord) -> ReviewRecord:
        data = self._storage.load()
        self._require_schedule(data, record.schedule_id)
        items = data.get(RECORDS_KEY, [])
        record.id = max((int(i["id"]) for i in items), default=0) + 1
        items.append(self._record_to_dict(record))
        data[RECORDS_KEY] = items
        self._storage.save(data)
        return record

    def list_review_records(self, schedule_id: int, user_id: int) -> list[ReviewRecord]:
        items = [
            self._record_from_dict(i)
            for i in self._storage.load().get(RECORDS_KEY, [])
            if i.get("schedule_id") == schedule_id and i.get("user_id") == user_id
        ]
        items.sort(key=lambda r: (r.reviewed_at, r.id or 0), reverse=True)
        return items

    def add_flashcard(self, flashcard: Flashcard) -> Flashcard:
        data = self._storage.load()
        self._require_schedule(data, flashcard.schedule_id)
        items = data.get(FLASHCARDS_KEY, [])
        flashcard.id = max((int(i["id"]) for i in items), default=0) + 1
        items.append(self._flashcard_to_dict(flashcard))
        data[FLASHCARDS_KEY] = items
        self._storage.save(data)
        return flashcard

    def replace_flashcards(
        self, schedule_id: int, user_id: int, flashcards: list[Flashcard]
    ) -> list[Flashcard]:
        data = self._storage.load()
        self._require_schedule(data, schedule_id)
        items = data.get(FLASHCARDS_KEY, [])
        next_id = max((int(i["id"]) for i in items), default=0) + 1
        remaining = [
            i
            for i in items
            if not (i.get("schedule_id") == schedule_id and i.get("user_id") == user_id)
        ]
        saved: list[Flashcard] = []
        for card in flashcards:
            card.schedule_id = schedule_id
            card.user_id = user_id
            card.id = next_id
            next_id += 1
            remaining.append(self._flashcard_to_dict(card))
            saved.append(card)
        data[FLASHCARDS_KEY] = remaining
        self._storage.save(data)
        return saved

    def list_flashcards(self, schedule_id: int, user_id: int) -> list[Flashcard]:
        matches = self._storage.filter_collection(
            FLASHCARDS_KEY,
            lambda i: i.get("schedule_id") == schedule_id and i.get("user_id") == user_id,
        )
        items = [self._flashcard_from_dict(i) for i in matches]
        items.sort(key=lambda f: (f.created_at, f.id or 0))
        return items

    def list_flashcard_counts_by_schedule_ids(
        self, schedule_ids: list[int], user_id: int
    ) -> dict[int, int]:
        target = set(schedule_ids)
        counts: dict[int, int] = {sid: 0 for sid in target}
        if not target:
            return counts
        matches = self._storage.filter_collection(
            FLASHCARDS_KEY,
            lambda i: i.get("schedule_id") in target and i.get("user_id") == user_id,
        )
        for row in matches:
            sid = int(row["schedule_id"])
            counts[sid] = counts.get(sid, 0) + 1
        return counts

    def delete_flashcard(self, flashcard_id: int, user_id: int) -> bool:
        data = self._storage.load()
        items = data.get(FLASHCARDS_KEY, [])
        remaining = [
            i for i in items if not (i.get("id") == flashcard_id and i.get("user_id") == user_id)
        ]
        if len(remaining) == len(items):
            return False
        data[FLASHCARDS_KEY] = remaining
        self._storage.save(data)
        return True

    @staticmethod
    def _session_to_dict(s: RevisionSession) -> dict[str, Any]:
        return {
            "id": s.id,
            "schedule_id": s.schedule_id,
            "user_id": s.user_id,
            "status": s.status,
            "flashcard_ratings": {str(k): v for k, v in s.flashcard_ratings.items()},
            "assessment_attempt_id": s.assessment_attempt_id,
            "final_outcome": s.final_outcome,
            "score_percentage": s.score_percentage,
            "started_at": s.started_at.isoformat(),
            "completed_at": s.completed_at.isoformat() if s.completed_at else None,
        }

    @staticmethod
    def _session_from_dict(item: dict[str, Any]) -> RevisionSession:
        raw_ratings = item.get("flashcard_ratings", {}) or {}
        ratings = {int(k): str(v) for k, v in raw_ratings.items()}
        attempt_id = item.get("assessment_attempt_id")
        score = item.get("score_percentage")
        return RevisionSession(
            id=int(item["id"]),
            schedule_id=int(item["schedule_id"]),
            user_id=int(item["user_id"]),
            status=str(item.get("status", "in_progress")),
            flashcard_ratings=ratings,
            assessment_attempt_id=int(attempt_id) if attempt_id is not None else None,
            final_outcome=str(item["final_outcome"]) if item.get("final_outcome") else None,
            score_percentage=float(score) if score is not None else None,
            started_at=_dt(item.get("started_at")),
            completed_at=_dt_or_none(item.get("completed_at")),
        )

    def add_session(self, session: RevisionSession) -> RevisionSession:
        data = self._storage.load()
        self._require_schedule(data, session.schedule_id)
        items = data.get(SESSIONS_KEY, [])
        session.id = max((int(i["id"]) for i in items), default=0) + 1
        items.append(self._session_to_dict(session))
        data[SESSIONS_KEY] = items
        self._storage.save(data)
        return session

    def get_session_by_id(self, session_id: int) -> RevisionSession | None:
        for item in self._storage.load().get(SESSIONS_KEY, []):
            if item.get("id") == session_id:
                return self._session_from_dict(item)
        return None

    def get_active_session_for_schedule(
        self, schedule_id: int, user_id: int
    ) -> RevisionSession | None:
        matches = [
            self._session_from_dict(i)
            for i in self._storage.load().get(SESSIONS_KEY, [])
            if i.get("schedule_id") == schedule_id
            and i.get("user_id") == user_id
            and i.get("status") == "in_progress"
        ]
        if not matches:
            return None
        matches.sort(key=lambda s: (s.started_at, s.id or 0), reverse=True)
        return matches[0]

    def update_session(self, session: RevisionSession) -> RevisionSession:
        data = self._storage.load()
        items = data.get(SESSIONS_KEY, [])
        for idx, item in enumerate(items):
            if item.get("id") == session.id:
                items[idx] = self._session_to_dict(session)
                data[SESSIONS_KEY] = items
                self._storage.save(data)
                return session
        raise RevisionSessionNotFoundError(
            f"Revision session with ID {session.id} was not found."
        )

    def list_sessions_by_schedule(
        self, schedule_id: int, user_id: int
    ) -> list[RevisionSession]:
        items = [
            self._session_from_dict(i)
            for i in self._storage.load().get(SESSIONS_KEY, [])
            if i.get("schedule_id") == schedule_id and i.get("user_id") == user_id
        ]
        items.sort(key=lambda s: (s.started_at, s.id or 0), reverse=True)
        return items
