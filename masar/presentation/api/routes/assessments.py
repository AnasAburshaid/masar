"""Assessment and attempt lifecycle endpoints for Masar REST API."""

from typing import Annotated
from fastapi import APIRouter, Depends, Path, status

from masar.application.schemas.assessment import (
    AssessmentAttemptResultSchema,
    AssessmentAttemptSummarySchema,
    AssessmentGenerationRequestSchema,
    AssessmentLibraryItemSchema,
    AssessmentLibraryOverviewSchema,
    AssessmentRecentAttemptItemSchema,
    AssessmentResponseSchema,
    AttemptSubmitRequestSchema,
)
from masar.application.services import (
    AssessmentGenerationService,
    AssessmentService,
)
from masar.domain.models import User
from masar.presentation.api.dependencies import (
    get_assessment_generation_service,
    get_assessment_service,
    get_current_user,
)

router = APIRouter(tags=["Topic Assessments"])


@router.post(
    "/topics/{topic_id}/assessments/generate",
    response_model=AssessmentResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Generate an AI-powered MCQ assessment for a topic",
)
def generate_topic_assessment(
    topic_id: Annotated[int, Path(..., gt=0, description="Topic ID to generate an assessment for")],
    payload: AssessmentGenerationRequestSchema,
    generation_service: Annotated[
        AssessmentGenerationService, Depends(get_assessment_generation_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AssessmentResponseSchema:
    """Generate and persist a topic MCQ assessment without exposing answer keys."""
    assessment = generation_service.generate_assessment(
        topic_id=topic_id,
        user_id=current_user.id or 1,
        question_count=payload.question_count,
        difficulty=payload.difficulty,
        persist=True,
    )
    return AssessmentResponseSchema.model_validate(assessment)


@router.get(
    "/topics/{topic_id}/assessments",
    response_model=list[AssessmentResponseSchema],
    status_code=status.HTTP_200_OK,
    summary="List assessments for a topic",
)
def list_topic_assessments(
    topic_id: Annotated[int, Path(..., gt=0, description="Topic ID whose assessments to list")],
    assessment_service: Annotated[AssessmentService, Depends(get_assessment_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[AssessmentResponseSchema]:
    """List existing assessments for a user-owned topic without answer keys."""
    assessments = assessment_service.list_assessments_by_topic(
        topic_id=topic_id,
        user_id=current_user.id or 1,
    )
    return [AssessmentResponseSchema.model_validate(a) for a in assessments]


@router.get(
    "/assessments",
    response_model=list[AssessmentResponseSchema],
    status_code=status.HTTP_200_OK,
    summary="List all assessments created for the current user",
)
def list_user_assessments(
    assessment_service: Annotated[AssessmentService, Depends(get_assessment_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[AssessmentResponseSchema]:
    """Retrieve all topic assessments belonging to the authenticated user."""
    assessments = assessment_service.list_assessments_by_user(
        user_id=current_user.id or 1,
    )
    return [AssessmentResponseSchema.model_validate(a) for a in assessments]


@router.get(
    "/assessments/library",
    response_model=AssessmentLibraryOverviewSchema,
    status_code=status.HTTP_200_OK,
    summary="List saved assessments enriched with topic, phase, journey, and attempt history",
)
def get_assessment_library(
    assessment_service: Annotated[AssessmentService, Depends(get_assessment_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AssessmentLibraryOverviewSchema:
    """Return enriched assessment library and recent completed attempts in a single request."""
    entries, recent = assessment_service.get_assessment_library(
        user_id=current_user.id or 1
    )
    return AssessmentLibraryOverviewSchema(
        assessments=[
            AssessmentLibraryItemSchema(
                id=item.assessment.id or 0,
                topic_id=item.assessment.topic_id,
                topic_title=item.topic_title,
                section_id=item.section_id,
                section_title=item.section_title,
                journey_id=item.journey_id,
                journey_title=item.journey_title,
                user_id=item.assessment.user_id,
                title=item.assessment.title,
                total_questions=item.assessment.total_questions,
                completed_attempts_count=item.completed_attempts_count,
                latest_attempt=(
                    AssessmentAttemptSummarySchema.model_validate(item.latest_attempt)
                    if item.latest_attempt is not None
                    else None
                ),
                created_at=item.assessment.created_at,
                updated_at=item.assessment.updated_at,
            )
            for item in entries
        ],
        recent_attempts=[
            AssessmentRecentAttemptItemSchema(
                attempt=AssessmentAttemptSummarySchema.model_validate(entry.attempt),
                assessment_id=entry.attempt.assessment_id,
                assessment_title=entry.assessment_title,
                topic_id=entry.topic_id,
                topic_title=entry.topic_title,
                section_title=entry.section_title,
                journey_id=entry.journey_id,
                journey_title=entry.journey_title,
            )
            for entry in recent
        ],
    )


@router.get(
    "/assessments/{assessment_id}",
    response_model=AssessmentResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Retrieve an assessment by ID",
)
def get_assessment(
    assessment_id: Annotated[int, Path(..., gt=0, description="Assessment ID to retrieve")],
    assessment_service: Annotated[AssessmentService, Depends(get_assessment_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AssessmentResponseSchema:
    """Retrieve a user-owned assessment without exposing correct answers or explanations."""
    assessment = assessment_service.get_assessment(
        assessment_id=assessment_id,
        user_id=current_user.id or 1,
    )
    return AssessmentResponseSchema.model_validate(assessment)


@router.delete(
    "/assessments/{assessment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an assessment by ID",
)
def delete_assessment(
    assessment_id: Annotated[int, Path(..., gt=0, description="Assessment ID to delete")],
    assessment_service: Annotated[AssessmentService, Depends(get_assessment_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    """Delete an assessment and its associated attempts."""
    assessment_service.delete_assessment(
        assessment_id=assessment_id,
        user_id=current_user.id or 1,
    )


@router.post(
    "/assessments/{assessment_id}/attempts",
    response_model=AssessmentAttemptSummarySchema,
    status_code=status.HTTP_201_CREATED,
    summary="Start a new attempt for an assessment",
)
def start_assessment_attempt(
    assessment_id: Annotated[int, Path(..., gt=0, description="Assessment ID to start an attempt for")],
    assessment_service: Annotated[AssessmentService, Depends(get_assessment_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AssessmentAttemptSummarySchema:
    """Create a new in-progress attempt for an existing user-owned assessment."""
    attempt = assessment_service.start_attempt(
        assessment_id=assessment_id,
        user_id=current_user.id or 1,
    )
    return AssessmentAttemptSummarySchema.model_validate(attempt)


@router.get(
    "/assessments/{assessment_id}/attempts",
    response_model=list[AssessmentAttemptSummarySchema],
    status_code=status.HTTP_200_OK,
    summary="List attempt history for an assessment",
)
def list_assessment_attempts(
    assessment_id: Annotated[int, Path(..., gt=0, description="Assessment ID whose attempts to list")],
    assessment_service: Annotated[AssessmentService, Depends(get_assessment_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[AssessmentAttemptSummarySchema]:
    """List past and current attempts for a user-owned assessment."""
    attempts = assessment_service.list_attempts(
        assessment_id=assessment_id,
        user_id=current_user.id or 1,
    )
    return [AssessmentAttemptSummarySchema.model_validate(a) for a in attempts]


@router.post(
    "/assessments/attempts/{attempt_id}/submit",
    response_model=AssessmentAttemptResultSchema,
    status_code=status.HTTP_200_OK,
    summary="Submit MCQ answers for an in-progress attempt and compute score",
)
def submit_assessment_attempt(
    attempt_id: Annotated[int, Path(..., gt=0, description="In-progress attempt ID to submit")],
    payload: AttemptSubmitRequestSchema,
    assessment_service: Annotated[AssessmentService, Depends(get_assessment_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AssessmentAttemptResultSchema:
    """Validate and grade submitted answers server-side, returning scored attempt results."""
    submitted_answers = [
        (item.question_id, item.selected_option_index) for item in payload.answers
    ]
    attempt, assessment = assessment_service.submit_attempt(
        attempt_id=attempt_id,
        user_id=current_user.id or 1,
        answers=submitted_answers,
    )
    return AssessmentAttemptResultSchema.from_domain(attempt, assessment)


@router.get(
    "/assessments/attempts/{attempt_id}",
    response_model=AssessmentAttemptResultSchema,
    status_code=status.HTTP_200_OK,
    summary="Retrieve details and results of an assessment attempt",
)
def get_assessment_attempt(
    attempt_id: Annotated[int, Path(..., gt=0, description="Attempt ID to retrieve")],
    assessment_service: Annotated[AssessmentService, Depends(get_assessment_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AssessmentAttemptResultSchema:
    """Retrieve attempt status and scored question feedback once completed."""
    attempt, assessment = assessment_service.get_attempt_result(
        attempt_id=attempt_id,
        user_id=current_user.id or 1,
    )
    return AssessmentAttemptResultSchema.from_domain(attempt, assessment)
