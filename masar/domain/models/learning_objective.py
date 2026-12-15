"""Learning objective domain model."""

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
class LearningObjective:
    """Represents a trackable learning objective inside a module or topic."""

    topic_id: int
    description: str
    is_completed: bool = False
    order: int = 0
    id: int | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    MAX_DESCRIPTION_LENGTH: ClassVar[int] = 1000

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate learning objective business rules."""
        if self.topic_id <= 0:
            raise InvalidIdError("Topic ID must be a positive integer.")
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Learning objective ID must be a positive integer.")
        if not isinstance(self.description, str) or not self.description.strip():
            raise EmptyFieldError("Learning objective description cannot be empty.")
        self.description = self.description.strip()
        if len(self.description) > self.MAX_DESCRIPTION_LENGTH:
            raise FieldLengthError(
                f"Learning objective description cannot exceed {self.MAX_DESCRIPTION_LENGTH} characters."
            )
        if self.order < 0:
            raise ValidationError("Learning objective order cannot be negative.")
        if not isinstance(self.is_completed, bool):
            raise ValidationError("Learning objective completion status must be a boolean.")

    def mark_completed(self) -> None:
        """Mark the learning objective as completed."""
        self.is_completed = True

    def mark_incomplete(self) -> None:
        """Mark the learning objective as incomplete."""
        self.is_completed = False

    def toggle_completion(self) -> bool:
        """Toggle completion status and return the updated state."""
        self.is_completed = not self.is_completed
        return self.is_completed

    def update(
        self,
        *,
        description: str | None = None,
        order: int | None = None,
        is_completed: bool | None = None,
    ) -> None:
        """Update learning objective attributes and revalidate."""
        if description is not None:
            self.description = description
        if order is not None:
            self.order = order
        if is_completed is not None:
            self.is_completed = is_completed
        self.validate()
