"""Domain models for spaced-repetition revision schedules, review history, and flashcards."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import ClassVar

from masar.domain.exceptions.base import EmptyFieldError, FieldLengthError, InvalidIdError
from masar.domain.exceptions.revision import (
    InvalidRevisionDataError,
    RevisionAccessDeniedError,
)

TARGET_TYPE_TOPIC = "topic"
TARGET_TYPE_SECTION = "section"


def _ensure_aware(value: datetime) -> datetime:
    """Treat naive datetimes as UTC so comparisons are always safe."""
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


@dataclass
class RevisionSchedule:
    """A user-owned revision schedule for one topic or one section of a journey.

    A user has at most one schedule per target; the review history of that schedule
    lives in append-only :class:`ReviewRecord` entries.
    """

    user_id: int
    journey_id: int
    target_type: str
    target_id: int
    next_review_at: datetime = field(default_factory=_utcnow)
    state: str = "new"
    interval_days: int = 0
    ease_factor: float = 2.5
    repetitions: int = 0
    lapses: int = 0
    last_reviewed_at: datetime | None = None
    revision_assessment_id: int | None = None
    id: int | None = None
    created_at: datetime = field(default_factory=_utcnow)
    updated_at: datetime = field(default_factory=_utcnow)

    VALID_TARGET_TYPES: ClassVar[frozenset[str]] = frozenset(
        {TARGET_TYPE_TOPIC, TARGET_TYPE_SECTION}
    )
    VALID_STATES: ClassVar[frozenset[str]] = frozenset(
        {"new", "learning", "review", "relearning"}
    )
    MIN_EASE_FACTOR: ClassVar[float] = 1.3

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate ownership references, target, scheduling state, and counters."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Revision schedule ID must be a positive integer.")
        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.journey_id <= 0:
            raise InvalidIdError("Journey ID must be a positive integer.")
        if self.target_id <= 0:
            raise InvalidIdError("Revision target ID must be a positive integer.")

        target_type = self.target_type.strip().lower() if isinstance(self.target_type, str) else ""
        if target_type not in self.VALID_TARGET_TYPES:
            raise InvalidRevisionDataError(
                f"Revision target type must be one of {sorted(self.VALID_TARGET_TYPES)}."
            )
        self.target_type = target_type

        state = self.state.strip().lower() if isinstance(self.state, str) else ""
        if state not in self.VALID_STATES:
            raise InvalidRevisionDataError(
                f"Revision state must be one of {sorted(self.VALID_STATES)}."
            )
        self.state = state

        if self.interval_days < 0:
            raise InvalidRevisionDataError("Revision interval_days cannot be negative.")
        if self.ease_factor < self.MIN_EASE_FACTOR:
            raise InvalidRevisionDataError(
                f"Revision ease_factor cannot be below {self.MIN_EASE_FACTOR}."
            )
        if self.repetitions < 0 or self.lapses < 0:
            raise InvalidRevisionDataError("Revision repetitions and lapses cannot be negative.")
        if self.revision_assessment_id is not None and self.revision_assessment_id <= 0:
            raise InvalidIdError("Assessment ID must be a positive integer.")

        self.next_review_at = _ensure_aware(self.next_review_at)
        if self.last_reviewed_at is not None:
            self.last_reviewed_at = _ensure_aware(self.last_reviewed_at)

    @property
    def is_topic_target(self) -> bool:
        """Return True when this schedule targets a single topic."""
        return self.target_type == TARGET_TYPE_TOPIC

    def is_due(self, as_of: datetime | None = None) -> bool:
        """Return True when the next review date is on or before ``as_of`` (default now)."""
        reference = _ensure_aware(as_of) if as_of is not None else _utcnow()
        return self.next_review_at <= reference

    def verify_ownership(self, user_id: int) -> None:
        """Ensure this schedule belongs to the specified user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.user_id != user_id:
            raise RevisionAccessDeniedError(
                "Access denied: this revision schedule belongs to another user."
            )


@dataclass
class ReviewRecord:
    """Immutable-by-convention history entry for one completed review of a schedule."""

    schedule_id: int
    user_id: int
    outcome: str
    scheduled_for: datetime
    previous_state: str = "new"
    new_state: str = "learning"
    previous_interval_days: int = 0
    new_interval_days: int = 0
    score_percentage: float | None = None
    assessment_attempt_id: int | None = None
    reviewed_at: datetime = field(default_factory=_utcnow)
    id: int | None = None

    VALID_OUTCOMES: ClassVar[frozenset[str]] = frozenset({"again", "hard", "good", "easy"})

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate references, outcome, state transition values and score bounds."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Review record ID must be a positive integer.")
        if self.schedule_id <= 0:
            raise InvalidIdError("Revision schedule ID must be a positive integer.")
        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.assessment_attempt_id is not None and self.assessment_attempt_id <= 0:
            raise InvalidIdError("Assessment attempt ID must be a positive integer.")

        outcome = self.outcome.strip().lower() if isinstance(self.outcome, str) else ""
        if outcome not in self.VALID_OUTCOMES:
            raise InvalidRevisionDataError(
                f"Review outcome must be one of {sorted(self.VALID_OUTCOMES)}."
            )
        self.outcome = outcome

        valid_states = RevisionSchedule.VALID_STATES
        if self.previous_state not in valid_states or self.new_state not in valid_states:
            raise InvalidRevisionDataError(
                f"Review states must be one of {sorted(valid_states)}."
            )
        if self.previous_interval_days < 0 or self.new_interval_days < 0:
            raise InvalidRevisionDataError("Review interval days cannot be negative.")
        if self.score_percentage is not None and not (0.0 <= self.score_percentage <= 100.0):
            raise InvalidRevisionDataError("Review score_percentage must be between 0 and 100.")

        self.scheduled_for = _ensure_aware(self.scheduled_for)
        self.reviewed_at = _ensure_aware(self.reviewed_at)

    def verify_ownership(self, user_id: int) -> None:
        """Ensure this review record belongs to the specified user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.user_id != user_id:
            raise RevisionAccessDeniedError(
                "Access denied: this review record belongs to another user."
            )


@dataclass
class Flashcard:
    """A generated front/back flashcard attached to a revision schedule."""

    schedule_id: int
    user_id: int
    front: str
    back: str
    topic_id: int | None = None
    id: int | None = None
    created_at: datetime = field(default_factory=_utcnow)

    MAX_FRONT_LENGTH: ClassVar[int] = 1000
    MAX_BACK_LENGTH: ClassVar[int] = 2000

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate references and non-empty bounded card text."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Flashcard ID must be a positive integer.")
        if self.schedule_id <= 0:
            raise InvalidIdError("Revision schedule ID must be a positive integer.")
        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.topic_id is not None and self.topic_id <= 0:
            raise InvalidIdError("Topic ID must be a positive integer.")

        if not self.front or not self.front.strip():
            raise EmptyFieldError("Flashcard front cannot be empty.")
        self.front = self.front.strip()
        if len(self.front) > self.MAX_FRONT_LENGTH:
            raise FieldLengthError(
                f"Flashcard front cannot exceed {self.MAX_FRONT_LENGTH} characters."
            )
        if not self.back or not self.back.strip():
            raise EmptyFieldError("Flashcard back cannot be empty.")
        self.back = self.back.strip()
        if len(self.back) > self.MAX_BACK_LENGTH:
            raise FieldLengthError(
                f"Flashcard back cannot exceed {self.MAX_BACK_LENGTH} characters."
            )
        self.created_at = _ensure_aware(self.created_at)

    def verify_ownership(self, user_id: int) -> None:
        """Ensure this flashcard belongs to the specified user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.user_id != user_id:
            raise RevisionAccessDeniedError("Access denied: this flashcard belongs to another user.")
