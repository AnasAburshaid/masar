"""Domain exceptions for In-App Notification operations."""

from masar.domain.exceptions.base import (
    AccessDeniedError,
    DomainError,
    EntityNotFoundError,
    ValidationError,
)


class NotificationError(DomainError):
    """Base exception for notification operations."""


class NotificationNotFoundError(EntityNotFoundError, NotificationError):
    """Raised when a specific notification cannot be found."""


class NotificationAccessDeniedError(AccessDeniedError, NotificationError):
    """Raised when a user accesses or modifies another user's notification."""


class InvalidNotificationDataError(ValidationError, NotificationError):
    """Raised when notification invariants are violated."""


class DuplicateNotificationError(InvalidNotificationDataError):
    """Raised when a duplicate notification would be created for the same due cycle."""
