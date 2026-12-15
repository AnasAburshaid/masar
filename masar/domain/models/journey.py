"""Journey domain model."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import ClassVar

from masar.domain.exceptions import (
    EmptyFieldError,
    FieldLengthError,
    InvalidIdError,
)
from masar.domain.models._text import normalize_optional_text, normalize_string_list


@dataclass
class Journey:
    """Represents a learning journey entity with rich roadmap metadata."""

    title: str
    description: str = ""
    id: int | None = None
    user_id: int | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    goals: list[str] = field(default_factory=list)
    expected_outcomes: list[str] = field(default_factory=list)
    estimated_duration: str = ""
    weekly_study_schedule: str = ""
    target_skills: list[str] = field(default_factory=list)

    MAX_TITLE_LENGTH: ClassVar[int] = 100
    MAX_DESCRIPTION_LENGTH: ClassVar[int] = 1000
    MAX_DURATION_LENGTH: ClassVar[int] = 150
    MAX_SCHEDULE_LENGTH: ClassVar[int] = 500

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate journey business rules."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Journey ID must be a positive integer.")
        if self.user_id is not None and self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if not self.title or not self.title.strip():
            raise EmptyFieldError("Journey title cannot be empty.")
        self.title = self.title.strip()
        if len(self.title) > self.MAX_TITLE_LENGTH:
            raise FieldLengthError(f"Journey title cannot exceed {self.MAX_TITLE_LENGTH} characters.")
        self.description = self.description.strip() if self.description else ""
        if len(self.description) > self.MAX_DESCRIPTION_LENGTH:
            raise FieldLengthError(f"Journey description cannot exceed {self.MAX_DESCRIPTION_LENGTH} characters.")
        self.goals = normalize_string_list(self.goals, field_name="Journey goals")
        self.expected_outcomes = normalize_string_list(
            self.expected_outcomes,
            field_name="Expected outcomes",
        )
        self.estimated_duration = normalize_optional_text(
            self.estimated_duration,
            field_name="Estimated duration",
            max_length=self.MAX_DURATION_LENGTH,
        )
        self.weekly_study_schedule = normalize_optional_text(
            self.weekly_study_schedule,
            field_name="Weekly study schedule",
            max_length=self.MAX_SCHEDULE_LENGTH,
        )
        self.target_skills = normalize_string_list(
            self.target_skills,
            field_name="Target skills",
            max_item_length=120,
        )

    def update(
        self,
        title: str,
        description: str = "",
        *,
        goals: list[str] | None = None,
        expected_outcomes: list[str] | None = None,
        estimated_duration: str | None = None,
        weekly_study_schedule: str | None = None,
        target_skills: list[str] | None = None,
    ) -> None:
        """Update journey metadata."""
        self.title = title
        self.description = description
        if goals is not None:
            self.goals = goals
        if expected_outcomes is not None:
            self.expected_outcomes = expected_outcomes
        if estimated_duration is not None:
            self.estimated_duration = estimated_duration
        if weekly_study_schedule is not None:
            self.weekly_study_schedule = weekly_study_schedule
        if target_skills is not None:
            self.target_skills = target_skills
        self.validate()

    @property
    def is_persisted(self) -> bool:
        """Return True if entity has been persisted with an assigned ID."""
        return self.id is not None

    def __str__(self) -> str:
        """Return user-friendly string representation."""
        prefix = f"[{self.id}]" if self.is_persisted else "[New]"
        return f"{prefix} {self.title}"
