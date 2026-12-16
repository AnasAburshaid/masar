"""Pydantic validation schemas for user learning profile data."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class ProfileItemSchema(BaseModel):
    """Schema representing an individual skill, experience, project, education, or goal."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    user_id: int
    category: str
    name: str
    level: Optional[str] = None
    description: Optional[str] = None
    duration: Optional[str] = None
    tools_used: list[str] = Field(default_factory=list)
    organization: Optional[str] = None
    role: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    is_current: bool = False
    highlights: list[str] = Field(default_factory=list)
    status: Optional[str] = None
    is_confirmed: bool
    source_type: str
    source_id: Optional[int] = None
    created_at: datetime
    updated_at: Optional[datetime] = None


class ProfileItemCreateSchema(BaseModel):
    """Schema for manually adding a new profile item."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    category: str = Field(
        ...,
        description="Category: 'skill', 'technology', 'language', 'experience', 'project', 'education', 'knowledge', or 'goal'",
    )
    name: str = Field(..., min_length=1, max_length=200, description="Name or title of the item")
    level: Optional[str] = Field(
        default=None,
        description="Optional mastery level: 'beginner', 'intermediate', 'advanced', 'expert'",
    )
    description: Optional[str] = Field(
        default=None,
        max_length=1000,
        description="Optional project/experience/education summary or learning goal context",
    )
    duration: Optional[str] = Field(
        default=None,
        max_length=100,
        description="Optional time spent or duration (e.g. '3 weeks', '40 hours')",
    )
    tools_used: list[str] = Field(
        default_factory=list,
        description="Optional tools, frameworks, or skills applied in this item",
    )
    organization: Optional[str] = Field(
        default=None,
        max_length=200,
        description="Optional company, institution, issuer, or client",
    )
    role: Optional[str] = Field(
        default=None,
        max_length=200,
        description="Optional role, qualification/degree, or domain context",
    )
    start_date: Optional[str] = Field(
        default=None,
        max_length=60,
        description="Optional start date or period",
    )
    end_date: Optional[str] = Field(
        default=None,
        max_length=60,
        description="Optional end date or goal target timeframe",
    )
    is_current: bool = Field(
        default=False,
        description="Whether this role, project, education, or goal is currently active",
    )
    highlights: list[str] = Field(
        default_factory=list,
        description="Optional key responsibilities, achievements, contributions, or milestones",
    )
    status: Optional[str] = Field(
        default=None,
        max_length=40,
        description="Optional status (e.g. 'active', 'in_progress', 'completed', 'paused')",
    )
    is_confirmed: bool = Field(
        default=True,
        description="Whether this item is confirmed by the user (defaults to True for manual entry)",
    )


class ProfileItemUpdateSchema(BaseModel):
    """Schema for editing an existing profile item."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category: Optional[str] = Field(default=None)
    level: Optional[str] = Field(default=None)
    description: Optional[str] = Field(default=None, max_length=1000)
    duration: Optional[str] = Field(default=None, max_length=100)
    tools_used: Optional[list[str]] = Field(default=None)
    organization: Optional[str] = Field(default=None, max_length=200)
    role: Optional[str] = Field(default=None, max_length=200)
    start_date: Optional[str] = Field(default=None, max_length=60)
    end_date: Optional[str] = Field(default=None, max_length=60)
    is_current: Optional[bool] = Field(default=None)
    highlights: Optional[list[str]] = Field(default=None)
    status: Optional[str] = Field(default=None, max_length=40)
    is_confirmed: Optional[bool] = Field(default=None)


class ProfileBioUpdateSchema(BaseModel):
    """Schema for updating user bio."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    bio: str = Field(..., max_length=1000, description="Brief professional background summary")


class LearningProfileResponseSchema(BaseModel):
    """Schema representing the full learning profile of a user."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    user_id: int
    bio: str
    confirmed_items: list[ProfileItemSchema]
    inferred_items: list[ProfileItemSchema]
    total_items: int


class ProfileExtractionConflictSchema(BaseModel):
    """Details when extracted document data differs from an existing profile entry."""

    name: str
    category: str
    existing_summary: str
    extracted_summary: str
    reason: str


class ProfileExtractionResponseSchema(BaseModel):
    """Response returned when items are extracted from a document or conversation."""

    extracted_items: list[ProfileItemSchema]
    skipped_duplicates: list[str] = Field(default_factory=list)
    ignored_unknown: list[str] = Field(default_factory=list)
    potential_conflicts: list[ProfileExtractionConflictSchema] = Field(default_factory=list)
    source_type: str
    source_id: int
