"""Journey endpoints for Masar REST API."""

from typing import Annotated
from fastapi import APIRouter, Body, Depends, Path, status

from masar.application.schemas.journey import (
    JourneyCreateSchema,
    JourneyResponseSchema,
    JourneyUpdateSchema,
)
from masar.application.schemas.journey_generation import GeneratedJourneyDraftSchema
from masar.application.schemas.journey_structure import (
    FullJourneyResponseSchema,
    GenerateJourneyFromDocumentRequestSchema,
)
from masar.application.schemas.progress import JourneyProgressSchema
from masar.application.services import JourneyService, JourneyStructureService, ProgressService
from masar.domain.models import User
from masar.presentation.api.dependencies import (
    get_current_user,
    get_journey_service,
    get_journey_structure_service,
    get_progress_service,
)
from masar.presentation.api.routes._journey_mappers import (
    to_full_journey_response,
    to_section_progress_schema,
)

router = APIRouter(prefix="/journeys", tags=["Journeys"])


@router.post(
    "",
    response_model=JourneyResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new learning journey",
)
def create_journey(
    payload: JourneyCreateSchema,
    journey_service: Annotated[JourneyService, Depends(get_journey_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> JourneyResponseSchema:
    """Create a new learning journey associated with the authenticated user."""
    journey = journey_service.create_journey(
        title=payload.title,
        description=payload.description,
        user_id=current_user.id,
        goals=payload.goals,
        expected_outcomes=payload.expected_outcomes,
        estimated_duration=payload.estimated_duration,
        weekly_study_schedule=payload.weekly_study_schedule,
        target_skills=payload.target_skills,
    )
    return JourneyResponseSchema.model_validate(journey)


@router.get(
    "",
    response_model=list[JourneyResponseSchema],
    status_code=status.HTTP_200_OK,
    summary="List all learning journeys for current user",
)
def list_journeys(
    journey_service: Annotated[JourneyService, Depends(get_journey_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[JourneyResponseSchema]:
    """Retrieve learning journeys owned by the authenticated user."""
    journeys = journey_service.list_journeys(user_id=current_user.id)
    return [JourneyResponseSchema.model_validate(j) for j in journeys]


@router.get(
    "/progress",
    response_model=list[JourneyProgressSchema],
    status_code=status.HTTP_200_OK,
    summary="Batch-retrieve progress for all learning journeys of current user",
)
def list_journeys_progress(
    progress_service: Annotated[ProgressService, Depends(get_progress_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[JourneyProgressSchema]:
    """Retrieve granular progress breakdowns across all journeys owned by the current user."""
    assert current_user.id is not None
    entries = progress_service.calculate_all_journeys_progress(current_user.id)
    results: list[JourneyProgressSchema] = []
    for journey, overall, section_breakdown in entries:
        assert journey.id is not None
        results.append(
            JourneyProgressSchema(
                journey_id=journey.id,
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
                sections=[
                    to_section_progress_schema(section, prog, items)
                    for section, prog, items in section_breakdown
                ],
            )
        )
    return results


@router.get(
    "/{journey_id}",
    response_model=JourneyResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Get a learning journey by ID",
)
def get_journey(
    journey_id: Annotated[int, Path(..., gt=0, description="The positive ID of the journey to retrieve")],
    journey_service: Annotated[JourneyService, Depends(get_journey_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> JourneyResponseSchema:
    """Retrieve a single learning journey by its unique identifier."""
    journey = journey_service.get_journey(journey_id, user_id=current_user.id)
    return JourneyResponseSchema.model_validate(journey)


@router.get(
    "/{journey_id}/full",
    response_model=FullJourneyResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Get complete enriched learning journey structure and multi-level progress",
)
def get_full_journey(
    journey_id: Annotated[int, Path(..., gt=0, description="The positive ID of the journey")],
    structure_service: Annotated[JourneyStructureService, Depends(get_journey_structure_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> FullJourneyResponseSchema:
    """Retrieve enriched journey metadata, ordered phases, modules, projects, objectives, requirements, notes, and progress."""
    detail = structure_service.get_full_journey(journey_id, user_id=current_user.id)
    return to_full_journey_response(detail)


@router.post(
    "/from-document/{document_id}",
    response_model=FullJourneyResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Generate and persist a structured learning journey from an uploaded document",
)
def generate_journey_from_document(
    document_id: Annotated[int, Path(..., gt=0, description="Uploaded document ID")],
    structure_service: Annotated[JourneyStructureService, Depends(get_journey_structure_service)],
    current_user: Annotated[User, Depends(get_current_user)],
    payload: Annotated[GenerateJourneyFromDocumentRequestSchema | None, Body()] = None,
) -> FullJourneyResponseSchema:
    """Convert an uploaded roadmap document via AI and persist the complete journey tree."""
    detail = structure_service.generate_and_persist_from_document(
        document_id=document_id,
        user_id=current_user.id or 1,
        extra_instructions=payload.extra_instructions if payload else "",
    )
    return to_full_journey_response(detail)


@router.post(
    "/from-plan",
    response_model=FullJourneyResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Persist a complete validated structured learning journey draft",
)
def create_journey_from_plan(
    payload: GeneratedJourneyDraftSchema,
    structure_service: Annotated[JourneyStructureService, Depends(get_journey_structure_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> FullJourneyResponseSchema:
    """Persist an enriched structured journey, phases, items, objectives, and requirements atomically."""
    detail = structure_service.persist_draft_schema(payload, user_id=current_user.id)
    return to_full_journey_response(detail)


@router.put(
    "/{journey_id}",
    response_model=JourneyResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Update a learning journey",
)
@router.patch(
    "/{journey_id}",
    response_model=JourneyResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Partially update a learning journey",
)
def update_journey(
    journey_id: Annotated[int, Path(..., gt=0, description="The positive ID of the journey to update")],
    payload: JourneyUpdateSchema,
    journey_service: Annotated[JourneyService, Depends(get_journey_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> JourneyResponseSchema:
    """Update title and/or description of an existing learning journey."""
    existing = journey_service.get_journey(journey_id, user_id=current_user.id)
    new_title = payload.title if payload.title is not None else existing.title
    new_description = payload.description if payload.description is not None else existing.description
    updated = journey_service.update_journey(
        journey_id,
        title=new_title,
        description=new_description,
        user_id=current_user.id,
        goals=payload.goals,
        expected_outcomes=payload.expected_outcomes,
        estimated_duration=payload.estimated_duration,
        weekly_study_schedule=payload.weekly_study_schedule,
        target_skills=payload.target_skills,
    )
    return JourneyResponseSchema.model_validate(updated)


@router.delete(
    "/{journey_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a learning journey",
)
def delete_journey(
    journey_id: Annotated[int, Path(..., gt=0, description="The positive ID of the journey to delete")],
    journey_service: Annotated[JourneyService, Depends(get_journey_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    """Delete a learning journey and cascade delete its sections, topics, and notes."""
    journey_service.delete_journey(journey_id, user_id=current_user.id)
