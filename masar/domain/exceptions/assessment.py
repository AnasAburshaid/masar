"""Domain exceptions for Topic Assessment operations."""

from masar.domain.exceptions.base import (
    AccessDeniedError,
    DomainError,
    EntityNotFoundError,
    ValidationError,
)


class AssessmentError(DomainError):
    """Base exception for topic assessment operations."""


class AssessmentNotFoundError(EntityNotFoundError, AssessmentError):
    """Raised when a specific assessment cannot be found."""


class AssessmentAttemptNotFoundError(EntityNotFoundError, AssessmentError):
    """Raised when a specific assessment attempt cannot be found."""


class AssessmentAccessDeniedError(AccessDeniedError, AssessmentError):
    """Raised when a user accesses or modifies another user's assessment or attempt."""


class InvalidAssessmentDataError(ValidationError, AssessmentError):
    """Raised when assessment, question, or attempt invariants are violated."""


class InsufficientTopicContextError(InvalidAssessmentDataError):
    """Raised when topic context is too ambiguous, conflicting, or minimal to generate MCQs."""
