"""Project requirement exceptions."""

from masar.domain.exceptions.base import EntityNotFoundError


class ProjectRequirementNotFoundError(EntityNotFoundError):
    """Raised when a requested project requirement cannot be found."""
