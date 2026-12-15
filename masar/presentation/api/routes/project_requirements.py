"""Project requirements and deliverables endpoints for Masar REST API."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, status

from masar.application.schemas.project_requirement import (
    NestedProjectRequirementCreateSchema,
    ProjectRequirementCreateSchema,
    ProjectRequirementResponseSchema,
    ProjectRequirementUpdateSchema,
)
from masar.application.services import ProjectRequirementService
from masar.domain.models import User
from masar.presentation.api.dependencies import (
    get_current_user,
    get_project_requirement_service,
)

router = APIRouter(tags=["Project Requirements"])


@router.post(
    "/requirements",
    response_model=ProjectRequirementResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Create a requirement or deliverable for a practical project",
)
def create_requirement(
    payload: ProjectRequirementCreateSchema,
    requirement_service: Annotated[
        ProjectRequirementService, Depends(get_project_requirement_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProjectRequirementResponseSchema:
    """Create a project requirement or deliverable."""
    requirement = requirement_service.create_requirement(
        topic_id=payload.topic_id,
        description=payload.description,
        requirement_type=payload.requirement_type,
        order=payload.order,
        user_id=current_user.id,
    )
    return ProjectRequirementResponseSchema.model_validate(requirement)


@router.post(
    "/topics/{topic_id}/requirements",
    response_model=ProjectRequirementResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Create a requirement or deliverable nested under a project topic",
)
def create_requirement_for_project(
    topic_id: Annotated[int, Path(..., gt=0, description="Parent project topic ID")],
    payload: NestedProjectRequirementCreateSchema,
    requirement_service: Annotated[
        ProjectRequirementService, Depends(get_project_requirement_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProjectRequirementResponseSchema:
    """Create a requirement or deliverable inside a project."""
    requirement = requirement_service.create_requirement(
        topic_id=topic_id,
        description=payload.description,
        requirement_type=payload.requirement_type,
        order=payload.order,
        user_id=current_user.id,
    )
    return ProjectRequirementResponseSchema.model_validate(requirement)


@router.get(
    "/topics/{topic_id}/requirements",
    response_model=list[ProjectRequirementResponseSchema],
    status_code=status.HTTP_200_OK,
    summary="List requirements and deliverables for a practical project",
)
def list_requirements(
    topic_id: Annotated[int, Path(..., gt=0, description="Project topic ID")],
    requirement_service: Annotated[
        ProjectRequirementService, Depends(get_project_requirement_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[ProjectRequirementResponseSchema]:
    """Retrieve all project requirements and deliverables in order."""
    requirements = requirement_service.list_requirements(topic_id, user_id=current_user.id)
    return [ProjectRequirementResponseSchema.model_validate(item) for item in requirements]


@router.get(
    "/requirements/{requirement_id}",
    response_model=ProjectRequirementResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Get a project requirement or deliverable by ID",
)
def get_requirement(
    requirement_id: Annotated[int, Path(..., gt=0, description="Project requirement ID")],
    requirement_service: Annotated[
        ProjectRequirementService, Depends(get_project_requirement_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProjectRequirementResponseSchema:
    """Retrieve a single project requirement or deliverable."""
    requirement = requirement_service.get_requirement(requirement_id, user_id=current_user.id)
    return ProjectRequirementResponseSchema.model_validate(requirement)


@router.put(
    "/requirements/{requirement_id}",
    response_model=ProjectRequirementResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Update a project requirement or deliverable",
)
@router.patch(
    "/requirements/{requirement_id}",
    response_model=ProjectRequirementResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Partially update a project requirement or deliverable",
)
def update_requirement(
    requirement_id: Annotated[int, Path(..., gt=0, description="Project requirement ID")],
    payload: ProjectRequirementUpdateSchema,
    requirement_service: Annotated[
        ProjectRequirementService, Depends(get_project_requirement_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProjectRequirementResponseSchema:
    """Update fields or completion status on a project requirement or deliverable."""
    updated = requirement_service.update_requirement(
        requirement_id,
        user_id=current_user.id,
        description=payload.description,
        requirement_type=payload.requirement_type,
        order=payload.order,
        is_completed=payload.is_completed,
    )
    return ProjectRequirementResponseSchema.model_validate(updated)


@router.patch(
    "/requirements/{requirement_id}/toggle",
    response_model=ProjectRequirementResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Toggle completion status of a project requirement or deliverable",
)
def toggle_requirement(
    requirement_id: Annotated[int, Path(..., gt=0, description="Project requirement ID")],
    requirement_service: Annotated[
        ProjectRequirementService, Depends(get_project_requirement_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProjectRequirementResponseSchema:
    """Toggle completion status on a project requirement independently."""
    updated = requirement_service.toggle_completion(requirement_id, user_id=current_user.id)
    return ProjectRequirementResponseSchema.model_validate(updated)


@router.patch(
    "/requirements/{requirement_id}/complete",
    response_model=ProjectRequirementResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Mark a project requirement or deliverable as completed",
)
def complete_requirement(
    requirement_id: Annotated[int, Path(..., gt=0, description="Project requirement ID")],
    requirement_service: Annotated[
        ProjectRequirementService, Depends(get_project_requirement_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProjectRequirementResponseSchema:
    """Mark a project requirement or deliverable as completed."""
    updated = requirement_service.set_completion(requirement_id, True, user_id=current_user.id)
    return ProjectRequirementResponseSchema.model_validate(updated)


@router.patch(
    "/requirements/{requirement_id}/incomplete",
    response_model=ProjectRequirementResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Mark a project requirement or deliverable as incomplete",
)
def incomplete_requirement(
    requirement_id: Annotated[int, Path(..., gt=0, description="Project requirement ID")],
    requirement_service: Annotated[
        ProjectRequirementService, Depends(get_project_requirement_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProjectRequirementResponseSchema:
    """Mark a project requirement or deliverable as incomplete."""
    updated = requirement_service.set_completion(requirement_id, False, user_id=current_user.id)
    return ProjectRequirementResponseSchema.model_validate(updated)


@router.delete(
    "/requirements/{requirement_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a project requirement or deliverable",
)
def delete_requirement(
    requirement_id: Annotated[int, Path(..., gt=0, description="Project requirement ID")],
    requirement_service: Annotated[
        ProjectRequirementService, Depends(get_project_requirement_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    """Delete a project requirement or deliverable."""
    requirement_service.delete_requirement(requirement_id, user_id=current_user.id)
