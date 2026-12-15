"""Pydantic validation schemas for Learning Journeys."""

from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class JourneyBaseSchema(BaseModel):
    """Shared Journey attributes."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class JourneyCreateSchema(JourneyBaseSchema):
    """Schema for creating a new Learning Journey."""

    title: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Non-empty journey title (max 100 characters)",
    )
    description: str = Field(
        default="",
        max_length=1000,
        description="Optional journey description (max 1000 characters)",
    )
    goals: list[str] = Field(
        default_factory=list,
        description="Learning goals for this journey",
    )
    expected_outcomes: list[str] = Field(
        default_factory=list,
        description="Expected mastery outcomes upon finishing the journey",
    )
    estimated_duration: str = Field(
        default="",
        max_length=150,
        description="Estimated total duration (e.g. '8 weeks', '140 hours')",
    )
    weekly_study_schedule: str = Field(
        default="",
        max_length=500,
        description="Suggested weekly study cadence or schedule",
    )
    target_skills: list[str] = Field(
        default_factory=list,
        description="Target skills and technologies developed in this journey",
    )


class JourneyUpdateSchema(JourneyBaseSchema):
    """Schema for updating an existing Learning Journey."""

    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="Updated journey title",
    )
    description: str | None = Field(
        default=None,
        max_length=1000,
        description="Updated journey description",
    )
    goals: list[str] | None = Field(default=None, description="Updated learning goals")
    expected_outcomes: list[str] | None = Field(
        default=None, description="Updated expected outcomes"
    )
    estimated_duration: str | None = Field(
        default=None, max_length=150, description="Updated estimated duration"
    )
    weekly_study_schedule: str | None = Field(
        default=None, max_length=500, description="Updated weekly study schedule"
    )
    target_skills: list[str] | None = Field(
        default=None, description="Updated target skills and technologies"
    )


class JourneyResponseSchema(JourneyBaseSchema):
    """Schema representing a Journey entity response."""

    model_config = ConfigDict(
        from_attributes=True,
        str_strip_whitespace=True,
        extra="ignore",
    )

    id: int = Field(..., gt=0, description="Positive entity identifier")
    user_id: int | None = Field(default=None, description="Owner user identifier")
    title: str = Field(..., min_length=1, max_length=100)
    description: str = Field(default="")
    goals: list[str] = Field(default_factory=list)
    expected_outcomes: list[str] = Field(default_factory=list)
    estimated_duration: str = Field(default="")
    weekly_study_schedule: str = Field(default="")
    target_skills: list[str] = Field(default_factory=list)
    created_at: datetime | str = Field(..., description="Creation timestamp")
