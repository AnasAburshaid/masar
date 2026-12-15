"""Pydantic v2 schemas for structured roadmap extraction from uploaded documents."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ExtractedChecklistItemSchema(BaseModel):
    """Represents an individual checklist item extracted from a document."""

    model_config = ConfigDict(extra="forbid")

    text: str = Field(..., min_length=1)
    checked: bool = Field(default=False)


class ExtractedTopicSchema(BaseModel):
    """Represents a module, topic, or sub-curriculum unit extracted from a phase."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=1)
    item_type: Literal["topic", "module", "project"] = Field(default="module")
    order: int = Field(default=0, ge=0)
    description: str = Field(default="")
    subtopics: list[str] = Field(default_factory=list)
    learning_objectives: list[str] = Field(default_factory=list)
    checklist: list[ExtractedChecklistItemSchema] = Field(default_factory=list)
    technologies: list[str] = Field(default_factory=list)


class ExtractedProjectSchema(BaseModel):
    """Represents a practical project with requirements, deliverables, and tools."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=1)
    order: int = Field(default=0, ge=0)
    description: str = Field(default="")
    requirements: list[str] = Field(default_factory=list)
    deliverables: list[str] = Field(default_factory=list)
    technologies: list[str] = Field(default_factory=list)
    checklist: list[ExtractedChecklistItemSchema] = Field(default_factory=list)


class ExtractedPhaseSchema(BaseModel):
    """Represents an ordered learning phase/section extracted from a roadmap document."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=1)
    order: int = Field(default=0, ge=0)
    duration: str = Field(default="")
    explanation: str = Field(default="")
    learning_objectives: list[str] = Field(default_factory=list)
    priorities: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    topics: list[ExtractedTopicSchema] = Field(default_factory=list)
    projects: list[ExtractedProjectSchema] = Field(default_factory=list)


class ExtractedScheduleEntrySchema(BaseModel):
    """Represents a parsed weekly/periodic study schedule entry."""

    model_config = ConfigDict(extra="forbid")

    period: str = Field(..., min_length=1)
    focus: str = Field(default="")
    hours: str = Field(default="")


class ExtractedRoadmapDocumentSchema(BaseModel):
    """Structured extraction output preserving full roadmap hierarchy and context."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=1)
    description: str = Field(default="")
    goals: list[str] = Field(default_factory=list)
    expected_outcomes: list[str] = Field(default_factory=list)
    estimated_duration: str = Field(default="")
    weekly_study_schedule: str = Field(default="")
    schedule_entries: list[ExtractedScheduleEntrySchema] = Field(default_factory=list)
    technologies: list[str] = Field(default_factory=list)
    milestones: list[str] = Field(default_factory=list)
    job_readiness_criteria: list[str] = Field(default_factory=list)
    priorities: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    phases: list[ExtractedPhaseSchema] = Field(default_factory=list)
    raw_sections: list[str] = Field(
        default_factory=list,
        description="Additional explanatory blocks preserved so important context is not lost",
    )
    warnings: list[str] = Field(
        default_factory=list,
        description="Non-fatal diagnostics for ambiguous, sparse, or scanned content",
    )
    page_count: int = Field(default=1, ge=1)
