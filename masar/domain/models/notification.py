"""Domain model for in-app due-revision notifications."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import ClassVar

from masar.domain.exceptions.base import EmptyFieldError, FieldLengthError, InvalidIdError
from masar.domain.exceptions.notification import (
    InvalidNotificationDataError,
    NotificationAccessDeniedError,
)
from masar.domain.models.revision import RevisionSchedule


def _ensure_aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


@dataclass
class Notification:
    """User-owned in-app notification tied to a due revision target cycle."""

    user_id: int
    title: str
    message: str
    notification_type: str = "revision_due"
    schedule_id: int | None = None
    target_type: str | None = None
    target_id: int | None = None
    due_cycle_at: datetime | None = None
    is_read: bool = False
    read_at: datetime | None = None
    id: int | None = None
    created_at: datetime = field(default_factory=_utcnow)

    MAX_TITLE_LENGTH: ClassVar[int] = 200
    MAX_MESSAGE_LENGTH: ClassVar[int] = 1000
    VALID_TYPES: ClassVar[frozenset[str]] = frozenset({"revision_due"})

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate ownership, notification type, target references, and text limits."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Notification ID must be a positive integer.")
        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.schedule_id is not None and self.schedule_id <= 0:
            raise InvalidIdError("Revision schedule ID must be a positive integer.")
        if self.target_id is not None and self.target_id <= 0:
            raise InvalidIdError("Revision target ID must be a positive integer.")

        clean_type = (
            self.notification_type.strip().lower()
            if isinstance(self.notification_type, str)
            else ""
        )
        if clean_type not in self.VALID_TYPES:
            raise InvalidNotificationDataError(
                f"Notification type must be one of {sorted(self.VALID_TYPES)}."
            )
        self.notification_type = clean_type

        if self.target_type is not None:
            clean_target = self.target_type.strip().lower()
            if clean_target not in RevisionSchedule.VALID_TARGET_TYPES:
                raise InvalidNotificationDataError(
                    f"Notification target_type must be one of {sorted(RevisionSchedule.VALID_TARGET_TYPES)}."
                )
            self.target_type = clean_target

        if not self.title or not self.title.strip():
            raise EmptyFieldError("Notification title cannot be empty.")
        self.title = self.title.strip()
        if len(self.title) > self.MAX_TITLE_LENGTH:
            raise FieldLengthError(
                f"Notification title cannot exceed {self.MAX_TITLE_LENGTH} characters."
            )

        if not self.message or not self.message.strip():
            raise EmptyFieldError("Notification message cannot be empty.")
        self.message = self.message.strip()
        if len(self.message) > self.MAX_MESSAGE_LENGTH:
            raise FieldLengthError(
                f"Notification message cannot exceed {self.MAX_MESSAGE_LENGTH} characters."
            )

        if self.due_cycle_at is not None:
            self.due_cycle_at = _ensure_aware(self.due_cycle_at)
        if self.read_at is not None:
            self.read_at = _ensure_aware(self.read_at)
        self.created_at = _ensure_aware(self.created_at)

    def mark_read(self, read_at: datetime | None = None) -> None:
        """Mark the notification as read deterministically."""
        if not self.is_read:
            self.is_read = True
            self.read_at = _ensure_aware(read_at) if read_at is not None else _utcnow()

    def verify_ownership(self, user_id: int) -> None:
        """Ensure this notification belongs to the specified user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.user_id != user_id:
            raise NotificationAccessDeniedError(
                "Access denied: this notification belongs to another user."
            )
