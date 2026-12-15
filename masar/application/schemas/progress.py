"""Pydantic validation schemas for Learning Progress."""

from pydantic import BaseModel, ConfigDict, Field


class ItemProgressSchema(BaseModel):
    """Schema representing progress for an individual module, topic, or project."""

    model_config = ConfigDict(extra="forbid")

    topic_id: int = Field(..., gt=0, description="Topic / learning item identifier")
    title: str = Field(..., description="Learning item title")
    item_type: str = Field(default="topic", description="Item classification (topic, module, project)")
    completed_items: int = Field(..., ge=0, description="Completed objectives/requirements (or 1 if leaf complete)")
    total_items: int = Field(..., ge=0, description="Total objectives/requirements (or 1 if leaf item)")
    percentage: float = Field(..., ge=0.0, le=100.0, description="Completion percentage for this item")
    is_complete: bool = Field(..., description="Whether this item is complete")
    uses_child_items: bool = Field(
        default=False,
        description="True when progress is derived from child objectives or project requirements",
    )


class SectionProgressSchema(BaseModel):
    """Schema representing progress details for a section."""

    model_config = ConfigDict(extra="forbid")

    section_id: int = Field(..., gt=0, description="Section identifier")
    title: str = Field(..., description="Section title")
    completed_topics: int = Field(..., ge=0, description="Number of completed topics")
    total_topics: int = Field(..., ge=0, description="Total number of topics in this section")
    percentage: float = Field(..., ge=0.0, le=100.0, description="Topic-level completion percentage (0.0 - 100.0)")
    detailed_percentage: float = Field(
        default=0.0,
        ge=0.0,
        le=100.0,
        description="Granular completion percentage incorporating objectives & project requirements",
    )
    completed_subitems: int = Field(default=0, ge=0, description="Completed child objectives/requirements")
    total_subitems: int = Field(default=0, ge=0, description="Total child objectives/requirements")
    completed_modules: int = Field(default=0, ge=0, description="Completed modules/topics in section")
    total_modules: int = Field(default=0, ge=0, description="Total modules/topics in section")
    completed_projects: int = Field(default=0, ge=0, description="Completed projects in section")
    total_projects: int = Field(default=0, ge=0, description="Total projects in section")
    is_complete: bool = Field(..., description="Whether all topics in section are completed")
    items: list[ItemProgressSchema] = Field(
        default_factory=list,
        description="Progress breakdown per module/topic/project in this section",
    )


class JourneyProgressSchema(BaseModel):
    """Schema representing detailed progress for a learning journey."""

    model_config = ConfigDict(extra="forbid")

    journey_id: int = Field(..., gt=0, description="Journey identifier")
    title: str = Field(..., description="Journey title")
    completed_topics: int = Field(..., ge=0, description="Number of completed topics across journey")
    total_topics: int = Field(..., ge=0, description="Total topics across journey")
    percentage: float = Field(..., ge=0.0, le=100.0, description="Overall topic-level completion percentage")
    detailed_percentage: float = Field(
        default=0.0,
        ge=0.0,
        le=100.0,
        description="Granular completion percentage incorporating objectives & project requirements",
    )
    completed_subitems: int = Field(default=0, ge=0, description="Completed child objectives/requirements")
    total_subitems: int = Field(default=0, ge=0, description="Total child objectives/requirements")
    completed_modules: int = Field(default=0, ge=0, description="Completed modules/topics across journey")
    total_modules: int = Field(default=0, ge=0, description="Total modules/topics across journey")
    completed_projects: int = Field(default=0, ge=0, description="Completed projects across journey")
    total_projects: int = Field(default=0, ge=0, description="Total projects across journey")
    is_complete: bool = Field(..., description="Whether entire journey is completed")
    sections: list[SectionProgressSchema] = Field(
        default_factory=list,
        description="Progress breakdown per section",
    )
