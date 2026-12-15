"""Section domain model."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import ClassVar

from masar.domain.exceptions import (
    EmptyFieldError,
    FieldLengthError,
    InvalidIdError,
    ValidationError,
)
from masar.domain.models._text import normalize_optional_text, normalize_string_list


@dataclass
class Section:
    """Represents a section or phase grouping learning items within a journey."""

    journey_id: int
    title: str
    id: int | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    order: int = 0
    duration: str = ""
    why_it_matters: str = ""
    learning_objectives: list[str] = field(default_factory=list)
    recommended_priorities: list[str] = field(default_factory=list)

    MAX_TITLE_LENGTH: ClassVar[int] = 100
    MAX_DURATION_LENGTH: ClassVar[int] = 150
    MAX_WHY_LENGTH: ClassVar[int] = 2000

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate section business rules."""
        if self.journey_id <= 0:
            raise InvalidIdError("Journey ID must be a positive integer.")
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Section ID must be a positive integer.")
        if not self.title or not self.title.strip():
            raise EmptyFieldError("Section title cannot be empty.")
        self.title = self.title.strip()
        if len(self.title) > self.MAX_TITLE_LENGTH:
            raise FieldLengthError(f"Section title cannot exceed {self.MAX_TITLE_LENGTH} characters.")
        if self.order < 0:
            raise ValidationError("Section order cannot be negative.")
        self.duration = normalize_optional_text(
            self.duration,
            field_name="Section duration",
            max_length=self.MAX_DURATION_LENGTH,
        )
        self.why_it_matters = normalize_optional_text(
            self.why_it_matters,
            field_name="Why phase matters",
            max_length=self.MAX_WHY_LENGTH,
        )
        self.learning_objectives = normalize_string_list(
            self.learning_objectives,
            field_name="Phase learning objectives",
        )
        self.recommended_priorities = normalize_string_list(
            self.recommended_priorities,
            field_name="Recommended priorities",
            max_items=30,
            max_item_length=150,
        )

    def rename(self, title: str) -> None:
        """Rename the section."""
        self.title = title
        self.validate()

    def update(
        self,
        *,
        title: str | None = None,
        order: int | None = None,
        duration: str | None = None,
        why_it_matters: str | None = None,
        learning_objectives: list[str] | None = None,
        recommended_priorities: list[str] | None = None,
    ) -> None:
        """Update section details."""
        if title is not None:
            self.title = title
        if order is not None:
            self.order = order
        if duration is not None:
            self.duration = duration
        if why_it_matters is not None:
            self.why_it_matters = why_it_matters
        if learning_objectives is not None:
            self.learning_objectives = learning_objectives
        if recommended_priorities is not None:
            self.recommended_priorities = recommended_priorities
        self.validate()

    @property
    def is_persisted(self) -> bool:
        """Return True if section has been persisted with an assigned ID."""
        return self.id is not None

    def __str__(self) -> str:
        """Return user-friendly string representation."""
        label = f"Section {self.id}" if self.is_persisted else "Section New"
        return f"[{label}] {self.title}"
