"""Learning profile domain models representing user skills, experience, and knowledge."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional

from masar.domain.exceptions.base import (
    EmptyFieldError,
    FieldLengthError,
    InvalidIdError,
    ValidationError,
)

VALID_CATEGORIES = {
    "skill",
    "technology",
    "language",
    "experience",
    "project",
    "education",
    "knowledge",
    "goal",
}

VALID_LEVELS = {"beginner", "intermediate", "advanced", "expert"}
VALID_STATUSES = {"active", "in_progress", "completed", "paused"}
VALID_SOURCES = {"document", "conversation", "manual"}
VALID_ACTIVITY_EVENTS = {
    "bio_updated",
    "item_added",
    "item_confirmed",
    "item_updated",
    "item_removed",
    "document_uploaded",
    "document_extracted",
    "document_extraction_failed",
}


@dataclass
class ProfileItem:
    """Represents a structured skill, experience, project, education, goal, or knowledge entry."""

    user_id: int
    category: str
    name: str
    level: Optional[str] = None
    description: Optional[str] = None
    duration: Optional[str] = None
    tools_used: list[str] = field(default_factory=list)
    organization: Optional[str] = None
    role: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    is_current: bool = False
    highlights: list[str] = field(default_factory=list)
    status: Optional[str] = None
    is_confirmed: bool = False
    source_type: str = "manual"
    source_id: Optional[int] = None
    id: Optional[int] = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = None

    MAX_NAME_LENGTH: int = 200
    MAX_DESCRIPTION_LENGTH: int = 1000
    MAX_DURATION_LENGTH: int = 100
    MAX_ORGANIZATION_LENGTH: int = 200
    MAX_ROLE_LENGTH: int = 200
    MAX_DATE_LENGTH: int = 60

    def __post_init__(self) -> None:
        self.validate()

    @staticmethod
    def _clean_optional_text(
        value: Optional[str],
        *,
        field_label: str,
        max_length: int,
    ) -> Optional[str]:
        if value is None:
            return None
        clean = value.strip()
        if not clean:
            return None
        if len(clean) > max_length:
            raise FieldLengthError(
                f"Profile item {field_label} cannot exceed {max_length} characters."
            )
        return clean

    @staticmethod
    def _clean_string_list(values: list[str], *, max_item_length: int, max_items: int = 30) -> list[str]:
        seen: set[str] = set()
        normalized: list[str] = []
        for entry in values:
            clean = str(entry).strip()
            if clean and clean.lower() not in seen:
                seen.add(clean.lower())
                normalized.append(clean[:max_item_length])
                if len(normalized) >= max_items:
                    break
        return normalized

    def validate(self) -> None:
        """Validate profile item invariants."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Profile item ID must be a positive integer.")

        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")

        if not self.name or not self.name.strip():
            raise EmptyFieldError("Profile item name cannot be empty.")

        clean_name = self.name.strip()
        if len(clean_name) > self.MAX_NAME_LENGTH:
            raise FieldLengthError(
                f"Profile item name cannot exceed {self.MAX_NAME_LENGTH} characters."
            )
        self.name = clean_name

        clean_category = self.category.strip().lower()
        if clean_category not in VALID_CATEGORIES:
            raise ValidationError(
                f"Invalid profile category '{self.category}'. Allowed categories: {', '.join(sorted(VALID_CATEGORIES))}."
            )
        self.category = clean_category

        if self.level is not None:
            clean_level = self.level.strip().lower()
            if not clean_level:
                self.level = None
            elif clean_level not in VALID_LEVELS:
                raise ValidationError(
                    f"Invalid skill level '{self.level}'. Allowed levels: {', '.join(sorted(VALID_LEVELS))}."
                )
            else:
                self.level = clean_level

        self.description = self._clean_optional_text(
            self.description,
            field_label="description",
            max_length=self.MAX_DESCRIPTION_LENGTH,
        )
        self.duration = self._clean_optional_text(
            self.duration,
            field_label="duration",
            max_length=self.MAX_DURATION_LENGTH,
        )
        self.organization = self._clean_optional_text(
            self.organization,
            field_label="organization",
            max_length=self.MAX_ORGANIZATION_LENGTH,
        )
        self.role = self._clean_optional_text(
            self.role,
            field_label="role",
            max_length=self.MAX_ROLE_LENGTH,
        )
        self.start_date = self._clean_optional_text(
            self.start_date,
            field_label="start_date",
            max_length=self.MAX_DATE_LENGTH,
        )
        self.end_date = self._clean_optional_text(
            self.end_date,
            field_label="end_date",
            max_length=self.MAX_DATE_LENGTH,
        )
        self.is_current = bool(self.is_current)

        if self.status is not None:
            clean_status = self.status.strip().lower().replace(" ", "_")
            if not clean_status:
                self.status = None
            elif clean_status not in VALID_STATUSES:
                raise ValidationError(
                    f"Invalid status '{self.status}'. Allowed statuses: {', '.join(sorted(VALID_STATUSES))}."
                )
            else:
                self.status = clean_status

        self.tools_used = self._clean_string_list(self.tools_used, max_item_length=80)
        self.highlights = self._clean_string_list(
            self.highlights, max_item_length=300, max_items=20
        )

        clean_source = self.source_type.strip().lower()
        if clean_source not in VALID_SOURCES:
            raise ValidationError(
                f"Invalid source type '{self.source_type}'. Allowed sources: {', '.join(sorted(VALID_SOURCES))}."
            )
        self.source_type = clean_source

        if self.source_id is not None and self.source_id <= 0:
            raise InvalidIdError("Source ID must be a positive integer.")

    def confirm(self) -> None:
        """Mark an AI-inferred profile item as user-confirmed."""
        self.is_confirmed = True
        self.updated_at = datetime.now(timezone.utc)

    def update(
        self,
        name: Optional[str] = None,
        category: Optional[str] = None,
        level: Optional[str] = None,
        description: Optional[str] = None,
        duration: Optional[str] = None,
        tools_used: Optional[list[str]] = None,
        organization: Optional[str] = None,
        role: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        is_current: Optional[bool] = None,
        highlights: Optional[list[str]] = None,
        status: Optional[str] = None,
        is_confirmed: Optional[bool] = None,
    ) -> None:
        """Update profile item attributes."""
        if name is not None:
            self.name = name
        if category is not None:
            self.category = category
        if level is not None:
            self.level = level
        if description is not None:
            self.description = description
        if duration is not None:
            self.duration = duration
        if tools_used is not None:
            self.tools_used = tools_used
        if organization is not None:
            self.organization = organization
        if role is not None:
            self.role = role
        if start_date is not None:
            self.start_date = start_date
        if end_date is not None:
            self.end_date = end_date
        if is_current is not None:
            self.is_current = is_current
        if highlights is not None:
            self.highlights = highlights
        if status is not None:
            self.status = status
        if is_confirmed is not None:
            self.is_confirmed = is_confirmed
        self.validate()
        self.updated_at = datetime.now(timezone.utc)


@dataclass
class LearningProfile:
    """Aggregate representing the user's complete knowledge, skills, and goals profile."""

    user_id: int
    bio: str = ""
    items: list[ProfileItem] = field(default_factory=list)

    @property
    def confirmed_items(self) -> list[ProfileItem]:
        """Return only verified, user-confirmed profile items."""
        return [i for i in self.items if i.is_confirmed]

    @property
    def inferred_items(self) -> list[ProfileItem]:
        """Return AI-inferred items awaiting user review."""
        return [i for i in self.items if not i.is_confirmed]

    @property
    def total_items(self) -> int:
        """Return total count of profile items."""
        return len(self.items)

    def get_by_category(self, category: str, confirmed_only: bool = False) -> list[ProfileItem]:
        """Filter profile items by category."""
        target = category.lower().strip()
        pool = self.confirmed_items if confirmed_only else self.items
        return [i for i in pool if i.category == target]


@dataclass
class ProfileActivity:
    """User-facing history entry tracking significant Knowledge Profile and Document milestones."""

    user_id: int
    event_type: str
    description: str
    category: Optional[str] = None
    item_id: Optional[int] = None
    document_id: Optional[int] = None
    id: Optional[int] = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    MAX_DESCRIPTION_LENGTH: int = 500

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate profile activity invariants."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Profile activity ID must be a positive integer.")
        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")

        clean_event = self.event_type.strip().lower()
        if clean_event not in VALID_ACTIVITY_EVENTS:
            raise ValidationError(
                f"Invalid profile activity event '{self.event_type}'."
            )
        self.event_type = clean_event

        if not self.description or not self.description.strip():
            raise EmptyFieldError("Profile activity description cannot be empty.")
        self.description = self.description.strip()[: self.MAX_DESCRIPTION_LENGTH]

        if self.category is not None:
            clean_cat = self.category.strip().lower()
            self.category = clean_cat if clean_cat in VALID_CATEGORIES else None
        if self.item_id is not None and self.item_id <= 0:
            raise InvalidIdError("Item ID must be a positive integer.")
        if self.document_id is not None and self.document_id <= 0:
            raise InvalidIdError("Document ID must be a positive integer.")
