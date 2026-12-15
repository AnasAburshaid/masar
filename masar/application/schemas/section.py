"""Pydantic validation schemas for Sections / Phases."""

from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class SectionBaseSchema(BaseModel):
    """Shared Section attributes."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class SectionCreateSchema(SectionBaseSchema):
    """Schema for creating a new Section / Phase."""

    journey_id: int = Field(..., gt=0, description="Parent journey identifier")
    title: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Non-empty section title (max 100 characters)",
    )
    order: int = Field(
        default=0,
        ge=0,
        description="Sequence order index",
    )
    duration: str = Field(
        default="",
        max_length=150,
        description="Duration or week range (e.g. 'Weeks 1-2')",
    )
    why_it_matters: str = Field(
        default="",
        max_length=2000,
        description="Explanation of why this phase matters",
    )
    learning_objectives: list[str] = Field(
        default_factory=list,
        description="Phase-level learning objectives",
    )
    recommended_priorities: list[str] = Field(
        default_factory=list,
        description="Recommended priority areas for this phase",
    )


class SectionUpdateSchema(SectionBaseSchema):
    """Schema for updating an existing Section / Phase."""

    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="Updated section title",
    )
    order: int | None = Field(
        default=None,
        ge=0,
        description="Updated sequence order index",
    )
    duration: str | None = Field(
        default=None, max_length=150, description="Updated duration or week range"
    )
    why_it_matters: str | None = Field(
        default=None, max_length=2000, description="Updated phase rationale"
    )
    learning_objectives: list[str] | None = Field(
        default=None, description="Updated phase-level learning objectives"
    )
    recommended_priorities: list[str] | None = Field(
        default=None, description="Updated recommended priorities"
    )


class SectionResponseSchema(SectionBaseSchema):
    """Schema representing a Section entity response."""

    model_config = ConfigDict(
        from_attributes=True,
        str_strip_whitespace=True,
        extra="ignore",
    )

    id: int = Field(..., gt=0, description="Positive entity identifier")
    journey_id: int = Field(..., gt=0, description="Parent journey identifier")
    title: str = Field(..., min_length=1, max_length=100)
    order: int = Field(default=0, ge=0)
    duration: str = Field(default="")
    why_it_matters: str = Field(default="")
    learning_objectives: list[str] = Field(default_factory=list)
    recommended_priorities: list[str] = Field(default_factory=list)
    created_at: datetime | str = Field(..., description="Creation timestamp")
