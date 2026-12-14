"""Domain exceptions for Revision & Spaced Repetition operations."""

from masar.domain.exceptions.base import (
    AccessDeniedError,
    DomainError,
    EntityNotFoundError,
    ValidationError,
)


class RevisionError(DomainError):
    """Base exception for revision operations."""


class RevisionScheduleNotFoundError(EntityNotFoundError, RevisionError):
    """Raised when a specific revision schedule cannot be found."""


class RevisionSessionNotFoundError(EntityNotFoundError, RevisionError):
    """Raised when a specific revision session cannot be found."""


class RevisionAccessDeniedError(AccessDeniedError, RevisionError):
    """Raised when a user accesses or modifies another user's revision data."""


class InvalidRevisionDataError(ValidationError, RevisionError):
    """Raised when revision schedule, review record, or flashcard invariants are violated."""


class DuplicateRevisionScheduleError(InvalidRevisionDataError):
    """Raised when a user already has a revision schedule for the same target."""
