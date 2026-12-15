"""Pydantic validation schemas for Project Requirements and Deliverables."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


NonEmptyRequirementStr = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=1000),
]

RequirementTypeLiteral = Literal["requirement", "deliverable"]


class ProjectRequirementCreateSchema(BaseModel):
    """Schema for creating a project requirement or deliverable."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    topic_id: int = Field(..., gt=0, description="Parent project topic ID")
    description: NonEmptyRequirementStr = Field(..., description="Requirement or deliverable description")
    requirement_type: RequirementTypeLiteral = Field(
        default="requirement",
        description="Item classification ('requirement' or 'deliverable')",
    )
    order: int = Field(default=0, ge=0, description="Display order within the project")


class NestedProjectRequirementCreateSchema(BaseModel):
    """Schema for creating a requirement via nested /topics/{topic_id}/requirements route."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    description: NonEmptyRequirementStr = Field(..., description="Requirement or deliverable description")
    requirement_type: RequirementTypeLiteral = Field(
        default="requirement",
        description="Item classification ('requirement' or 'deliverable')",
    )
    order: int = Field(default=0, ge=0, description="Display order within the project")


class ProjectRequirementUpdateSchema(BaseModel):
    """Schema for updating a project requirement or deliverable."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    description: NonEmptyRequirementStr | None = Field(default=None)
    requirement_type: RequirementTypeLiteral | None = Field(default=None)
    order: int | None = Field(default=None, ge=0)
    is_completed: bool | None = Field(default=None)


class ProjectRequirementResponseSchema(BaseModel):
    """Schema for serializing ProjectRequirement entities in API responses."""

    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int = Field(..., gt=0)
    topic_id: int = Field(..., gt=0)
    description: str
    requirement_type: str
    is_completed: bool
    order: int = Field(default=0, ge=0)
    created_at: datetime
