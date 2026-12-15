"""Project requirement and deliverable domain model."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import ClassVar

from masar.domain.exceptions import (
    EmptyFieldError,
    FieldLengthError,
    InvalidIdError,
    ValidationError,
)


@dataclass
class ProjectRequirement:
    """Represents a trackable requirement or deliverable within a practical project."""

    topic_id: int
    description: str
    requirement_type: str = "requirement"
    is_completed: bool = False
    order: int = 0
    id: int | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    MAX_DESCRIPTION_LENGTH: ClassVar[int] = 1000
    VALID_REQUIREMENT_TYPES: ClassVar[tuple[str, ...]] = ("requirement", "deliverable")

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate project requirement business rules."""
        if self.topic_id <= 0:
            raise InvalidIdError("Topic ID must be a positive integer.")
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Project requirement ID must be a positive integer.")
        if not isinstance(self.description, str) or not self.description.strip():
            raise EmptyFieldError("Project requirement description cannot be empty.")
        self.description = self.description.strip()
        if len(self.description) > self.MAX_DESCRIPTION_LENGTH:
            raise FieldLengthError(
                f"Project requirement description cannot exceed {self.MAX_DESCRIPTION_LENGTH} characters."
            )
        if not self.requirement_type or not isinstance(self.requirement_type, str):
            raise ValidationError(
                f"Requirement type must be one of: {self.VALID_REQUIREMENT_TYPES}"
            )
        self.requirement_type = self.requirement_type.strip().lower()
        if self.requirement_type not in self.VALID_REQUIREMENT_TYPES:
            raise ValidationError(
                f"Invalid requirement type '{self.requirement_type}'. "
                f"Must be one of: {self.VALID_REQUIREMENT_TYPES}"
            )
        if self.order < 0:
            raise ValidationError("Project requirement order cannot be negative.")
        if not isinstance(self.is_completed, bool):
            raise ValidationError("Project requirement completion status must be a boolean.")

    def mark_completed(self) -> None:
        """Mark the project requirement as completed."""
        self.is_completed = True

    def mark_incomplete(self) -> None:
        """Mark the project requirement as incomplete."""
        self.is_completed = False

    def toggle_completion(self) -> bool:
        """Toggle completion status and return the updated state."""
        self.is_completed = not self.is_completed
        return self.is_completed

    def update(
        self,
        *,
        description: str | None = None,
        requirement_type: str | None = None,
        order: int | None = None,
        is_completed: bool | None = None,
    ) -> None:
        """Update project requirement attributes and revalidate."""
        if description is not None:
            self.description = description
        if requirement_type is not None:
            self.requirement_type = requirement_type
        if order is not None:
            self.order = order
        if is_completed is not None:
            self.is_completed = is_completed
        self.validate()
