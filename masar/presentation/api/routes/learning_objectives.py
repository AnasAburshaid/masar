"""Learning objectives endpoints for Masar REST API."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, status

from masar.application.schemas.learning_objective import (
    LearningObjectiveCreateSchema,
    LearningObjectiveResponseSchema,
    LearningObjectiveUpdateSchema,
    NestedLearningObjectiveCreateSchema,
)
from masar.application.services import LearningObjectiveService
from masar.domain.models import User
from masar.presentation.api.dependencies import (
    get_current_user,
    get_learning_objective_service,
)

router = APIRouter(tags=["Learning Objectives"])


@router.post(
    "/objectives",
    response_model=LearningObjectiveResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new learning objective for a module or topic",
)
def create_objective(
    payload: LearningObjectiveCreateSchema,
    objective_service: Annotated[LearningObjectiveService, Depends(get_learning_objective_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> LearningObjectiveResponseSchema:
    """Create a learning objective on a topic/module."""
    objective = objective_service.create_objective(
        topic_id=payload.topic_id,
        description=payload.description,
        order=payload.order,
        user_id=current_user.id,
    )
    return LearningObjectiveResponseSchema.model_validate(objective)


@router.post(
    "/topics/{topic_id}/objectives",
    response_model=LearningObjectiveResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new learning objective inside a topic/module",
)
def create_objective_for_topic(
    topic_id: Annotated[int, Path(..., gt=0, description="Parent topic/module ID")],
    payload: NestedLearningObjectiveCreateSchema,
    objective_service: Annotated[LearningObjectiveService, Depends(get_learning_objective_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> LearningObjectiveResponseSchema:
    """Create a learning objective nested under a topic/module."""
    objective = objective_service.create_objective(
        topic_id=topic_id,
        description=payload.description,
        order=payload.order,
        user_id=current_user.id,
    )
    return LearningObjectiveResponseSchema.model_validate(objective)


@router.get(
    "/topics/{topic_id}/objectives",
    response_model=list[LearningObjectiveResponseSchema],
    status_code=status.HTTP_200_OK,
    summary="List learning objectives for a topic/module",
)
def list_objectives(
    topic_id: Annotated[int, Path(..., gt=0, description="Topic ID whose objectives to list")],
    objective_service: Annotated[LearningObjectiveService, Depends(get_learning_objective_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[LearningObjectiveResponseSchema]:
    """Retrieve all learning objectives for a topic ordered sequentially."""
    objectives = objective_service.list_objectives(topic_id, user_id=current_user.id)
    return [LearningObjectiveResponseSchema.model_validate(item) for item in objectives]


@router.get(
    "/objectives/{objective_id}",
    response_model=LearningObjectiveResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Get a learning objective by ID",
)
def get_objective(
    objective_id: Annotated[int, Path(..., gt=0, description="Learning objective ID")],
    objective_service: Annotated[LearningObjectiveService, Depends(get_learning_objective_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> LearningObjectiveResponseSchema:
    """Retrieve a single learning objective."""
    objective = objective_service.get_objective(objective_id, user_id=current_user.id)
    return LearningObjectiveResponseSchema.model_validate(objective)


@router.put(
    "/objectives/{objective_id}",
    response_model=LearningObjectiveResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Update a learning objective",
)
@router.patch(
    "/objectives/{objective_id}",
    response_model=LearningObjectiveResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Partially update a learning objective",
)
def update_objective(
    objective_id: Annotated[int, Path(..., gt=0, description="Learning objective ID")],
    payload: LearningObjectiveUpdateSchema,
    objective_service: Annotated[LearningObjectiveService, Depends(get_learning_objective_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> LearningObjectiveResponseSchema:
    """Update description, order, or completion state of a learning objective."""
    updated = objective_service.update_objective(
        objective_id,
        user_id=current_user.id,
        description=payload.description,
        order=payload.order,
        is_completed=payload.is_completed,
    )
    return LearningObjectiveResponseSchema.model_validate(updated)


@router.patch(
    "/objectives/{objective_id}/toggle",
    response_model=LearningObjectiveResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Toggle completion status of a learning objective",
)
def toggle_objective(
    objective_id: Annotated[int, Path(..., gt=0, description="Learning objective ID")],
    objective_service: Annotated[LearningObjectiveService, Depends(get_learning_objective_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> LearningObjectiveResponseSchema:
    """Toggle completion status on a learning objective independently."""
    updated = objective_service.toggle_completion(objective_id, user_id=current_user.id)
    return LearningObjectiveResponseSchema.model_validate(updated)


@router.patch(
    "/objectives/{objective_id}/complete",
    response_model=LearningObjectiveResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Mark a learning objective as completed",
)
def complete_objective(
    objective_id: Annotated[int, Path(..., gt=0, description="Learning objective ID")],
    objective_service: Annotated[LearningObjectiveService, Depends(get_learning_objective_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> LearningObjectiveResponseSchema:
    """Mark a learning objective as completed."""
    updated = objective_service.set_completion(objective_id, True, user_id=current_user.id)
    return LearningObjectiveResponseSchema.model_validate(updated)


@router.patch(
    "/objectives/{objective_id}/incomplete",
    response_model=LearningObjectiveResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Mark a learning objective as incomplete",
)
def incomplete_objective(
    objective_id: Annotated[int, Path(..., gt=0, description="Learning objective ID")],
    objective_service: Annotated[LearningObjectiveService, Depends(get_learning_objective_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> LearningObjectiveResponseSchema:
    """Mark a learning objective as incomplete."""
    updated = objective_service.set_completion(objective_id, False, user_id=current_user.id)
    return LearningObjectiveResponseSchema.model_validate(updated)


@router.delete(
    "/objectives/{objective_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a learning objective",
)
def delete_objective(
    objective_id: Annotated[int, Path(..., gt=0, description="Learning objective ID")],
    objective_service: Annotated[LearningObjectiveService, Depends(get_learning_objective_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    """Delete a learning objective."""
    objective_service.delete_objective(objective_id, user_id=current_user.id)
