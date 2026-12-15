"""Pydantic v2 validation schemas for AI-generated structured learning journeys."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from masar.application.schemas.topic import ProjectDetailsSchema


class GeneratedObjectiveDraftSchema(BaseModel):
    """Validated AI-generated learning objective belonging to a single module or topic."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    description: str = Field(..., min_length=2, max_length=1000)
    order: int = Field(default=0, ge=0)


class GeneratedRequirementDraftSchema(BaseModel):
    """Validated AI-generated requirement or deliverable belonging to a project."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    description: str = Field(..., min_length=2, max_length=1000)
    requirement_type: Literal["requirement", "deliverable"] = Field(default="requirement")
    order: int = Field(default=0, ge=0)


class GeneratedLearningItemDraftSchema(BaseModel):
    """Validated AI-generated module, topic, or practical project within a phase."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(..., min_length=2, max_length=100)
    item_type: Literal["topic", "module", "project"] = Field(default="module")
    order: int = Field(default=0, ge=0)
    description: str = Field(default="", max_length=2000)
    objectives: list[GeneratedObjectiveDraftSchema] = Field(default_factory=list)
    project_details: ProjectDetailsSchema | None = Field(default=None)
    requirements: list[GeneratedRequirementDraftSchema] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def _reject_compressed_checklist_title(cls, value: str) -> str:
        if "\n" in value or "[ ]" in value or "[x]" in value.lower() or "•" in value:
            raise ValueError(
                "Learning item title must be concise and must not compress a checklist."
            )
        return value

    @model_validator(mode="after")
    def _validate_item_type_invariants(self) -> "GeneratedLearningItemDraftSchema":
        if self.item_type != "project":
            if self.project_details is not None:
                raise ValueError(
                    "project_details is only allowed when item_type is 'project'."
                )
            if self.requirements:
                raise ValueError(
                    "Project requirements are only allowed when item_type is 'project'."
                )
        return self


class GeneratedPhaseDraftSchema(BaseModel):
    """Validated AI-generated learning phase/section preserving roadmap order."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(..., min_length=2, max_length=100)
    order: int = Field(default=0, ge=0)
    duration: str = Field(default="", max_length=150)
    why_it_matters: str = Field(default="", max_length=2000)
    learning_objectives: list[str] = Field(default_factory=list)
    recommended_priorities: list[str] = Field(default_factory=list)
    items: list[GeneratedLearningItemDraftSchema] = Field(default_factory=list)


class GeneratedJourneyDraftSchema(BaseModel):
    """Root validated schema for structured AI learning journey generation output."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(..., min_length=2, max_length=100)
    description: str = Field(default="", max_length=1000)
    goals: list[str] = Field(default_factory=list)
    expected_outcomes: list[str] = Field(default_factory=list)
    estimated_duration: str = Field(default="", max_length=150)
    weekly_study_schedule: str = Field(default="", max_length=500)
    target_skills: list[str] = Field(default_factory=list)
    phases: list[GeneratedPhaseDraftSchema] = Field(default_factory=list)

    @model_validator(mode="after")
    def _require_non_empty_curriculum(self) -> "GeneratedJourneyDraftSchema":
        if not self.phases:
            raise ValueError("Generated learning journey must include at least one phase.")
        if not any(phase.items for phase in self.phases):
            raise ValueError(
                "Generated learning journey must include at least one learning module, topic, or project."
            )
        return self
