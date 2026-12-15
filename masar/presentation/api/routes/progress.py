"""Progress endpoints for Masar REST API."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, status

from masar.application.schemas.progress import (
    ItemProgressSchema,
    JourneyProgressSchema,
    SectionProgressSchema,
)
from masar.application.services import ProgressService
from masar.domain.models import ItemProgress, Progress, Section, User
from masar.presentation.api.dependencies import (
    get_current_user,
    get_progress_service,
)

router = APIRouter(tags=["Progress"])


def _to_item_progress_schema(item: ItemProgress) -> ItemProgressSchema:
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


def _to_section_progress_schema(
    section: Section,
    prog: Progress,
    items: list[ItemProgress],
) -> SectionProgressSchema:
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
        items=[_to_item_progress_schema(item) for item in items],
    )


@router.get(
    "/journeys/{journey_id}/progress",
    response_model=JourneyProgressSchema,
    status_code=status.HTTP_200_OK,
    summary="Get learning progress for a journey",
)
def get_journey_progress(
    journey_id: Annotated[int, Path(..., gt=0, description="The positive ID of the journey")],
    progress_service: Annotated[ProgressService, Depends(get_progress_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> JourneyProgressSchema:
    """Retrieve overall learning progress and per-section / per-item breakdowns for a journey."""
    journey, overall, section_breakdown = progress_service.calculate_journey_granular_progress(
        journey_id, user_id=current_user.id
    )

    sections_schema = [
        _to_section_progress_schema(section, prog, items)
        for section, prog, items in section_breakdown
    ]

    return JourneyProgressSchema(
        journey_id=journey_id,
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
        sections=sections_schema,
    )


@router.get(
    "/sections/{section_id}/progress",
    response_model=SectionProgressSchema,
    status_code=status.HTTP_200_OK,
    summary="Get learning progress for a section",
)
def get_section_progress(
    section_id: Annotated[int, Path(..., gt=0, description="The positive ID of the section")],
    progress_service: Annotated[ProgressService, Depends(get_progress_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> SectionProgressSchema:
    """Retrieve learning progress for a specific section and its items."""
    section, prog, items = progress_service.calculate_section_detailed_progress(
        section_id, user_id=current_user.id
    )
    return _to_section_progress_schema(section, prog, items)


@router.get(
    "/topics/{topic_id}/progress",
    response_model=ItemProgressSchema,
    status_code=status.HTTP_200_OK,
    summary="Get granular progress for a single module, topic, or project",
)
def get_topic_progress(
    topic_id: Annotated[int, Path(..., gt=0, description="The positive ID of the topic/module/project")],
    progress_service: Annotated[ProgressService, Depends(get_progress_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ItemProgressSchema:
    """Retrieve completion progress for an individual module, topic, or practical project."""
    item = progress_service.calculate_topic_progress(topic_id, user_id=current_user.id)
    return _to_item_progress_schema(item)
