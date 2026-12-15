"""Pydantic validation schemas for Learning Items (Topics, Modules, and Projects)."""

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class ProjectDetailsSchema(BaseModel):
    """Schema for practical project metadata."""

    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True, extra="forbid")

    description: str = Field(default="", max_length=2000)
    objectives: list[str] = Field(default_factory=list)
    deliverables: list[str] = Field(default_factory=list)
    technologies: list[str] = Field(default_factory=list)


class TopicBaseSchema(BaseModel):
    """Shared Topic / Learning Item attributes."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class TopicCreateSchema(TopicBaseSchema):
    """Schema for creating a new Topic, Module, or Practical Project."""

    section_id: int = Field(..., gt=0, description="Parent section identifier")
    title: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Non-empty learning item title (max 100 characters)",
    )
    is_completed: bool = Field(
        default=False,
        description="Completion status",
    )
    item_type: Literal["topic", "module", "project"] = Field(
        default="topic",
        description="Explicit learning item type ('topic', 'module', or 'project')",
    )
    order: int = Field(
        default=0,
        ge=0,
        description="Sequence order index within the section",
    )
    description: str = Field(
        default="",
        max_length=2000,
        description="Optional module or item description",
    )
    project_details: ProjectDetailsSchema | None = Field(
        default=None,
        description="Project-specific metadata (only valid when item_type is 'project')",
    )


class TopicUpdateSchema(TopicBaseSchema):
    """Schema for updating an existing Topic, Module, or Project."""

    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="Updated learning item title",
    )
    is_completed: bool | None = Field(
        default=None,
        description="Updated completion status",
    )
    item_type: Literal["topic", "module", "project"] | None = Field(
        default=None,
        description="Updated learning item type",
    )
    order: int | None = Field(
        default=None,
        ge=0,
        description="Updated sequence order index",
    )
    description: str | None = Field(
        default=None,
        max_length=2000,
        description="Updated description",
    )
    project_details: ProjectDetailsSchema | None = Field(
        default=None,
        description="Updated project details",
    )


class TopicResponseSchema(TopicBaseSchema):
    """Schema representing a Learning Item (Topic / Module / Project) entity response."""

    model_config = ConfigDict(
        from_attributes=True,
        str_strip_whitespace=True,
        extra="ignore",
    )

    id: int = Field(..., gt=0, description="Positive entity identifier")
    section_id: int = Field(..., gt=0, description="Parent section identifier")
    title: str = Field(..., min_length=1, max_length=100)
    is_completed: bool = Field(default=False)
    item_type: str = Field(default="topic")
    order: int = Field(default=0, ge=0)
    description: str = Field(default="")
    project_details: ProjectDetailsSchema | None = Field(default=None)
    created_at: datetime | str = Field(..., description="Creation timestamp")
