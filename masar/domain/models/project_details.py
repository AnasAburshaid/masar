"""Project details value object for practical projects inside learning journeys."""

from dataclasses import dataclass, field
from typing import ClassVar

from masar.domain.models._text import normalize_optional_text, normalize_string_list


@dataclass
class ProjectDetails:
    """Structured metadata describing a practical project learning item."""

    description: str = ""
    objectives: list[str] = field(default_factory=list)
    deliverables: list[str] = field(default_factory=list)
    technologies: list[str] = field(default_factory=list)

    MAX_DESCRIPTION_LENGTH: ClassVar[int] = 2000

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate and normalize project-specific metadata."""
        self.description = normalize_optional_text(
            self.description,
            field_name="Project description",
            max_length=self.MAX_DESCRIPTION_LENGTH,
        )
        self.objectives = normalize_string_list(
            self.objectives,
            field_name="Project objectives",
        )
        self.deliverables = normalize_string_list(
            self.deliverables,
            field_name="Project deliverables",
        )
        self.technologies = normalize_string_list(
            self.technologies,
            field_name="Project technologies",
            max_item_length=120,
        )
