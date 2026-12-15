"""Topic domain model."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import ClassVar

from masar.domain.exceptions import (
    EmptyFieldError,
    FieldLengthError,
    InvalidIdError,
    ValidationError,
)
from masar.domain.models._text import normalize_optional_text
from masar.domain.models.project_details import ProjectDetails


@dataclass
class Topic:
    """Represents a learning item (module/topic or practical project) within a section."""

    section_id: int
    title: str
    is_completed: bool = False
    id: int | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    item_type: str = "topic"
    order: int = 0
    description: str = ""
    project_details: ProjectDetails | None = None

    MAX_TITLE_LENGTH: ClassVar[int] = 100
    MAX_DESCRIPTION_LENGTH: ClassVar[int] = 2000
    VALID_ITEM_TYPES: ClassVar[tuple[str, ...]] = ("topic", "module", "project")

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate topic/learning item business rules."""
        if self.section_id <= 0:
            raise InvalidIdError("Section ID must be a positive integer.")
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Topic ID must be a positive integer.")
        if not self.title or not self.title.strip():
            raise EmptyFieldError("Topic title cannot be empty.")
        self.title = self.title.strip()
        if len(self.title) > self.MAX_TITLE_LENGTH:
            raise FieldLengthError(f"Topic title cannot exceed {self.MAX_TITLE_LENGTH} characters.")

        if not self.item_type or not isinstance(self.item_type, str):
            raise ValidationError(
                f"Learning item type must be one of: {self.VALID_ITEM_TYPES}"
            )
        self.item_type = self.item_type.strip().lower()
        if self.item_type not in self.VALID_ITEM_TYPES:
            raise ValidationError(
                f"Invalid learning item type '{self.item_type}'. Must be one of: {self.VALID_ITEM_TYPES}"
            )

        if self.order < 0:
            raise ValidationError("Learning item order cannot be negative.")

        self.description = normalize_optional_text(
            self.description,
            field_name="Learning item description",
            max_length=self.MAX_DESCRIPTION_LENGTH,
        )

        if self.item_type == "project":
            if self.project_details is None:
                self.project_details = ProjectDetails()
            else:
                self.project_details.validate()
        elif self.project_details is not None:
            raise ValidationError(
                "Project details can only be attached when item_type is 'project'."
            )

    def rename(self, title: str) -> None:
        """Rename the topic."""
        self.title = title
        self.validate()

    def update(
        self,
        *,
        title: str | None = None,
        item_type: str | None = None,
        order: int | None = None,
        description: str | None = None,
        project_details: ProjectDetails | None = None,
    ) -> None:
        """Update learning item metadata."""
        if title is not None:
            self.title = title
        if item_type is not None:
            self.item_type = item_type
            if self.item_type.strip().lower() != "project" and project_details is None:
                self.project_details = None
        if order is not None:
            self.order = order
        if description is not None:
            self.description = description
        if project_details is not None:
            self.project_details = project_details
        self.validate()

    @property
    def is_project(self) -> bool:
        """Return True when this item is a practical project."""
        return self.item_type == "project"

    @property
    def is_module(self) -> bool:
        """Return True when this item is a learning module or topic."""
        return self.item_type in {"topic", "module"}

    def mark_completed(self) -> None:
        """Mark topic as completed."""
        self.is_completed = True

    def mark_pending(self) -> None:
        """Mark topic as pending (not completed)."""
        self.is_completed = False

    def set_status(self, is_completed: bool) -> None:
        """Set topic completion status."""
        self.is_completed = bool(is_completed)

    def toggle_status(self) -> bool:
        """Toggle completion status and return new status."""
        self.is_completed = not self.is_completed
        return self.is_completed

    @property
    def is_persisted(self) -> bool:
        """Return True if topic has been persisted with an assigned ID."""
        return self.id is not None

    def __str__(self) -> str:
        """Return user-friendly string representation."""
        status_box = "[✓]" if self.is_completed else "[ ]"
        prefix = f"Topic {self.id}" if self.is_persisted else "Topic New"
        return f"[{prefix}] {status_box} {self.title}"
