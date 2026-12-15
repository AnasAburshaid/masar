"""Shared response mapping helpers for full enriched journey and section endpoints."""

from masar.application.schemas.journey_structure import (
    FullJourneyResponseSchema,
    FullSectionResponseSchema,
    FullTopicItemResponseSchema,
)
from masar.application.schemas.learning_objective import LearningObjectiveResponseSchema
from masar.application.schemas.note import NoteResponseSchema
from masar.application.schemas.progress import (
    ItemProgressSchema,
    JourneyProgressSchema,
    SectionProgressSchema,
)
from masar.application.schemas.project_requirement import ProjectRequirementResponseSchema
from masar.application.schemas.topic import ProjectDetailsSchema
from masar.application.services.journey_structure_service import (
    FullJourneyDetail,
    FullSectionDetail,
    FullTopicDetail,
)
from masar.domain.models import ItemProgress, Progress, Section


def to_item_progress_schema(item: ItemProgress) -> ItemProgressSchema:
    """Convert ItemProgress domain value object to API schema."""
    return ItemProgressSchema(
        topic_id=item.topic_id,
        title=item.title,
        item_type=item.item_type,
        completed_items=item.completed_items,
        total_items=item.total_items,
        percentage=item.percentage,
        is_complete=item.is_complete,
        uses_child_items=item.uses_child_items,
    )


def to_section_progress_schema(
    section: Section,
    prog: Progress,
    items: list[ItemProgress],
) -> SectionProgressSchema:
    """Convert Section progress tuple to API schema."""
    return SectionProgressSchema(
        section_id=section.id or 0,
        title=section.title,
        completed_topics=prog.completed_topics,
        total_topics=prog.total_topics,
        percentage=prog.percentage,
        detailed_percentage=prog.detailed_percentage,
        completed_subitems=prog.completed_subitems,
        total_subitems=prog.total_subitems,
        completed_modules=prog.completed_modules,
        total_modules=prog.total_modules,
        completed_projects=prog.completed_projects,
        total_projects=prog.total_projects,
        is_complete=prog.is_complete,
        items=[to_item_progress_schema(item) for item in items],
    )


def to_full_topic_item_response(detail: FullTopicDetail) -> FullTopicItemResponseSchema:
    """Convert aggregated topic detail into FullTopicItemResponseSchema."""
    topic = detail.topic
    pd_schema = (
        ProjectDetailsSchema(
            description=topic.project_details.description,
            objectives=list(topic.project_details.objectives),
            deliverables=list(topic.project_details.deliverables),
            technologies=list(topic.project_details.technologies),
        )
        if topic.project_details is not None
        else None
    )
    return FullTopicItemResponseSchema(
        id=topic.id or 0,
        section_id=topic.section_id,
        title=topic.title,
        is_completed=topic.is_completed,
        item_type=topic.item_type,
        order=topic.order,
        description=topic.description,
        project_details=pd_schema,
        created_at=topic.created_at,
        progress=to_item_progress_schema(detail.progress),
        objectives=[
            LearningObjectiveResponseSchema.model_validate(obj)
            for obj in detail.objectives
        ],
        requirements=[
            ProjectRequirementResponseSchema.model_validate(req)
            for req in detail.requirements
        ],
        notes=[NoteResponseSchema.model_validate(note) for note in detail.notes],
    )


def to_full_section_response(detail: FullSectionDetail) -> FullSectionResponseSchema:
    """Convert aggregated section detail into FullSectionResponseSchema."""
    section = detail.section
    prog = detail.progress
    item_progresses = [item.progress for item in detail.items]
    return FullSectionResponseSchema(
        id=section.id or 0,
        journey_id=section.journey_id,
        title=section.title,
        order=section.order,
        duration=section.duration,
        why_it_matters=section.why_it_matters,
        learning_objectives=list(section.learning_objectives),
        recommended_priorities=list(section.recommended_priorities),
        created_at=section.created_at,
        progress=to_section_progress_schema(section, prog, item_progresses),
        modules_count=prog.total_modules,
        projects_count=prog.total_projects,
        completed_modules_count=prog.completed_modules,
        completed_projects_count=prog.completed_projects,
        items=[to_full_topic_item_response(item) for item in detail.items],
    )


def to_full_journey_response(detail: FullJourneyDetail) -> FullJourneyResponseSchema:
    """Convert complete aggregated journey detail into FullJourneyResponseSchema."""
    journey = detail.journey
    overall = detail.progress
    section_responses = [to_full_section_response(sec) for sec in detail.sections]
    return FullJourneyResponseSchema(
        id=journey.id or 0,
        user_id=journey.user_id,
        title=journey.title,
        description=journey.description,
        goals=list(journey.goals),
        expected_outcomes=list(journey.expected_outcomes),
        estimated_duration=journey.estimated_duration,
        weekly_study_schedule=journey.weekly_study_schedule,
        target_skills=list(journey.target_skills),
        created_at=journey.created_at,
        progress=JourneyProgressSchema(
            journey_id=journey.id or 0,
            title=journey.title,
            completed_topics=overall.completed_topics,
            total_topics=overall.total_topics,
            percentage=overall.percentage,
            detailed_percentage=overall.detailed_percentage,
            completed_subitems=overall.completed_subitems,
            total_subitems=overall.total_subitems,
            completed_modules=overall.completed_modules,
            total_modules=overall.total_modules,
            completed_projects=overall.completed_projects,
            total_projects=overall.total_projects,
            is_complete=overall.is_complete,
            sections=[sec_resp.progress for sec_resp in section_responses],
        ),
        sections=section_responses,
    )
