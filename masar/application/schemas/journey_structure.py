"""Pydantic v2 schemas for full enriched journey persistence and aggregated retrieval."""

from pydantic import BaseModel, ConfigDict, Field

from masar.application.schemas.journey import JourneyResponseSchema
from masar.application.schemas.learning_objective import LearningObjectiveResponseSchema
from masar.application.schemas.note import NoteResponseSchema
from masar.application.schemas.progress import (
    ItemProgressSchema,
    JourneyProgressSchema,
    SectionProgressSchema,
)
from masar.application.schemas.project_requirement import ProjectRequirementResponseSchema
from masar.application.schemas.section import SectionResponseSchema
from masar.application.schemas.topic import TopicResponseSchema


class GenerateJourneyFromDocumentRequestSchema(BaseModel):
    """Optional request parameters when generating and persisting a journey from an uploaded document."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    extra_instructions: str = Field(
        default="",
        max_length=1000,
        description="Optional customization instructions without inventing unsupported content",
    )


class FullTopicItemResponseSchema(TopicResponseSchema):
    """Full topic, module, or project payload including sub-items, notes, and granular progress."""

    progress: ItemProgressSchema = Field(..., description="Granular progress for this learning item")
    objectives: list[LearningObjectiveResponseSchema] = Field(
        default_factory=list,
        description="Trackable learning objectives attached to this module/topic",
    )
    requirements: list[ProjectRequirementResponseSchema] = Field(
        default_factory=list,
        description="Trackable requirements and deliverables for this project",
    )
    notes: list[NoteResponseSchema] = Field(
        default_factory=list,
        description="Developer study notes attached to this item",
    )


class FullSectionResponseSchema(SectionResponseSchema):
    """Full phase/section payload including detailed items and progress metrics."""

    progress: SectionProgressSchema = Field(..., description="Phase-level completion progress")
    modules_count: int = Field(default=0, ge=0, description="Number of learning modules/topics in this phase")
    projects_count: int = Field(default=0, ge=0, description="Number of practical projects in this phase")
    completed_modules_count: int = Field(default=0, ge=0)
    completed_projects_count: int = Field(default=0, ge=0)
    items: list[FullTopicItemResponseSchema] = Field(
        default_factory=list,
        description="Ordered learning modules, topics, and projects in this phase",
    )


class FullJourneyResponseSchema(JourneyResponseSchema):
    """Complete enriched journey structure including ordered phases, items, checklists, and progress."""

    progress: JourneyProgressSchema = Field(..., description="Overall journey completion progress")
    sections: list[FullSectionResponseSchema] = Field(
        default_factory=list,
        description="Ordered learning phases with full curriculum breakdown",
    )
