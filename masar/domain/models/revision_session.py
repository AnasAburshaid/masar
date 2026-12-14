"""Domain model for an active or completed revision session."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import ClassVar

from masar.domain.exceptions.base import InvalidIdError
from masar.domain.exceptions.revision import (
    InvalidRevisionDataError,
    RevisionAccessDeniedError,
)
from masar.domain.models.revision import ReviewRecord


def _ensure_aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


@dataclass
class RevisionSession:
    """Tracks one user revision session combining flashcard ratings and MCQ quiz attempt."""

    schedule_id: int
    user_id: int
    status: str = "in_progress"
    flashcard_ratings: dict[int, str] = field(default_factory=dict)
    assessment_attempt_id: int | None = None
    final_outcome: str | None = None
    score_percentage: float | None = None
    started_at: datetime = field(default_factory=_utcnow)
    completed_at: datetime | None = None
    id: int | None = None

    VALID_STATUSES: ClassVar[frozenset[str]] = frozenset({"in_progress", "completed"})

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate ownership, status, flashcard ratings, and score bounds."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Revision session ID must be a positive integer.")
        if self.schedule_id <= 0:
            raise InvalidIdError("Revision schedule ID must be a positive integer.")
        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.assessment_attempt_id is not None and self.assessment_attempt_id <= 0:
            raise InvalidIdError("Assessment attempt ID must be a positive integer.")

        clean_status = self.status.strip().lower() if isinstance(self.status, str) else ""
        if clean_status not in self.VALID_STATUSES:
            raise InvalidRevisionDataError(
                f"Revision session status must be one of {sorted(self.VALID_STATUSES)}."
            )
        self.status = clean_status

        normalized_ratings: dict[int, str] = {}
        for card_id, outcome in self.flashcard_ratings.items():
            if isinstance(card_id, bool) or int(card_id) <= 0:
                raise InvalidIdError("Flashcard ID must be a positive integer.")
            clean_outcome = outcome.strip().lower() if isinstance(outcome, str) else ""
            if clean_outcome not in ReviewRecord.VALID_OUTCOMES:
                raise InvalidRevisionDataError(
                    f"Flashcard recall outcome must be one of {sorted(ReviewRecord.VALID_OUTCOMES)}."
                )
            normalized_ratings[int(card_id)] = clean_outcome
        self.flashcard_ratings = normalized_ratings

        if self.final_outcome is not None:
            clean_final = self.final_outcome.strip().lower()
            if clean_final not in ReviewRecord.VALID_OUTCOMES:
                raise InvalidRevisionDataError(
                    f"Final outcome must be one of {sorted(ReviewRecord.VALID_OUTCOMES)}."
                )
            self.final_outcome = clean_final

        if self.score_percentage is not None and not (0.0 <= self.score_percentage <= 100.0):
            raise InvalidRevisionDataError("Session score_percentage must be between 0.0 and 100.0.")

        self.started_at = _ensure_aware(self.started_at)
        if self.completed_at is not None:
            self.completed_at = _ensure_aware(self.completed_at)

    def rate_flashcard(self, flashcard_id: int, outcome: str) -> None:
        """Record or update a learner's recall rating for one flashcard during an active session."""
        if self.status != "in_progress":
            raise InvalidRevisionDataError("Cannot rate flashcards on a completed revision session.")
        if isinstance(flashcard_id, bool) or flashcard_id <= 0:
            raise InvalidIdError("Flashcard ID must be a positive integer.")
        clean_outcome = outcome.strip().lower() if isinstance(outcome, str) else ""
        if clean_outcome not in ReviewRecord.VALID_OUTCOMES:
            raise InvalidRevisionDataError(
                f"Flashcard recall outcome must be one of {sorted(ReviewRecord.VALID_OUTCOMES)}."
            )
        self.flashcard_ratings[flashcard_id] = clean_outcome

    def attach_attempt(self, attempt_id: int, score_percentage: float) -> None:
        """Link a completed revision MCQ quiz attempt to this active session."""
        if self.status != "in_progress":
            raise InvalidRevisionDataError("Cannot attach quiz attempt to a completed revision session.")
        if isinstance(attempt_id, bool) or attempt_id <= 0:
            raise InvalidIdError("Assessment attempt ID must be a positive integer.")
        if not (0.0 <= score_percentage <= 100.0):
            raise InvalidRevisionDataError("Session score_percentage must be between 0.0 and 100.0.")
        self.assessment_attempt_id = attempt_id
        self.score_percentage = score_percentage

    def complete(
        self,
        final_outcome: str,
        *,
        score_percentage: float | None = None,
        completed_at: datetime | None = None,
    ) -> None:
        """Transition this session from in_progress to completed."""
        if self.status != "in_progress":
            raise InvalidRevisionDataError("Revision session has already been completed.")
        clean_final = final_outcome.strip().lower() if isinstance(final_outcome, str) else ""
        if clean_final not in ReviewRecord.VALID_OUTCOMES:
            raise InvalidRevisionDataError(
                f"Final outcome must be one of {sorted(ReviewRecord.VALID_OUTCOMES)}."
            )
        self.final_outcome = clean_final
        if score_percentage is not None:
            self.score_percentage = score_percentage
        self.status = "completed"
        self.completed_at = _ensure_aware(completed_at) if completed_at is not None else _utcnow()
        self.validate()

    def verify_ownership(self, user_id: int) -> None:
        """Ensure this revision session belongs to the specified user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.user_id != user_id:
            raise RevisionAccessDeniedError(
                "Access denied: this revision session belongs to another user."
            )
