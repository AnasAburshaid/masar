"""Progress endpoints for Masar REST API."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, status

from masar.application.schemas.progress import (
    ItemProgressSchema,
    JourneyProgressSchema,
    SectionProgressSchema,
)
from masar.application.services import ProgressService
from masar.domain.models import User
from masar.presentation.api.dependencies import (
    get_current_user,
    get_progress_service,
)
from masar.presentation.api.routes._journey_mappers import (
    to_item_progress_schema,
    to_section_progress_schema,
)

router = APIRouter(tags=["Progress"])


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
        to_section_progress_schema(section, prog, items)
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
    return to_section_progress_schema(section, prog, items)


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
    return to_item_progress_schema(item)
