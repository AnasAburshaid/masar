"""Pydantic validation schemas for Learning Objectives."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


NonEmptyObjectiveStr = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=1000),
]


class LearningObjectiveCreateSchema(BaseModel):
    """Schema for creating a learning objective within a module or topic."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    topic_id: int = Field(..., gt=0, description="Parent topic/module ID")
    description: NonEmptyObjectiveStr = Field(..., description="Objective description")
    order: int = Field(default=0, ge=0, description="Display order within the topic")


class NestedLearningObjectiveCreateSchema(BaseModel):
    """Schema for creating a learning objective via nested /topics/{topic_id}/objectives route."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    description: NonEmptyObjectiveStr = Field(..., description="Objective description")
    order: int = Field(default=0, ge=0, description="Display order within the topic")


class LearningObjectiveUpdateSchema(BaseModel):
    """Schema for updating a learning objective."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    description: NonEmptyObjectiveStr | None = Field(default=None, description="Updated objective description")
    order: int | None = Field(default=None, ge=0, description="Updated display order")
    is_completed: bool | None = Field(default=None, description="Updated completion state")


class LearningObjectiveResponseSchema(BaseModel):
    """Schema for serializing LearningObjective entities in API responses."""

    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int = Field(..., gt=0)
    topic_id: int = Field(..., gt=0)
    description: str
    is_completed: bool
    order: int = Field(default=0, ge=0)
    created_at: datetime
