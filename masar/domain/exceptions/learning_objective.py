"""Learning objective exceptions."""

from masar.domain.exceptions.base import EntityNotFoundError


class LearningObjectiveNotFoundError(EntityNotFoundError):
    """Raised when a requested learning objective cannot be found."""
