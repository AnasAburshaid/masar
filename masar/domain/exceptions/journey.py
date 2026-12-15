"""Journey domain exceptions."""

from masar.domain.exceptions.base import EntityNotFoundError, ValidationError


class JourneyNotFoundError(EntityNotFoundError):
    """Raised when a specific journey is not found."""


class JourneyGenerationError(ValidationError):
    """Raised when AI-generated structured journey output fails validation or grounding checks."""
