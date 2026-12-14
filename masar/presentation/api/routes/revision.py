"""Revision & spaced-repetition REST API endpoints."""

from typing import Annotated, Literal
from fastapi import APIRouter, Body, Depends, Path, Query, status

from masar.application.schemas.assessment import (
    AssessmentResponseSchema,
    AttemptSubmitRequestSchema,
)
from masar.application.schemas.revision import (
    CompleteRevisionSessionRequestSchema,
    FlashcardGenerationRequestSchema,
    FlashcardResponseSchema,
    ReviewRecordResponseSchema,
    RevisionDueItemSchema,
    RevisionQuizGenerationRequestSchema,
    RevisionSessionCompletionResponseSchema,
    RevisionSessionQuizResultSchema,
    RevisionSessionResponseSchema,
    SubmitFlashcardRatingsRequestSchema,
)
from masar.application.services import (
    RevisionGenerationService,
    RevisionService,
    RevisionSessionService,
)
from masar.domain.exceptions.assessment import AssessmentNotFoundError
from masar.domain.models import User
from masar.presentation.api.dependencies import (
    get_current_user,
    get_revision_generation_service,
    get_revision_service,
    get_revision_session_service,
)

router = APIRouter(tags=["Revision"])

TargetTypePath = Annotated[
    Literal["topic", "section"],
    Path(..., description="Revision target type ('topic' or 'section')"),
]
TargetIdPath = Annotated[int, Path(..., gt=0, description="Positive target identifier")]
SessionIdPath = Annotated[int, Path(..., gt=0, description="Positive revision session ID")]


@router.get(
    "/revision/due",
    response_model=list[RevisionDueItemSchema],
    status_code=status.HTTP_200_OK,
    summary="List currently due revision targets",
)
def list_due_revisions(
    session_service: Annotated[RevisionSessionService, Depends(get_revision_session_service)],
    current_user: Annotated[User, Depends(get_current_user)],
    journey_id: Annotated[int | None, Query(gt=0, description="Optional journey filter")] = None,
) -> list[RevisionDueItemSchema]:
    """Return currently due topics and sections without exposing future review dates."""
    summaries = session_service.list_due_items_enriched(
        user_id=current_user.id or 1,
        journey_id=journey_id,
    )
    return [
        RevisionDueItemSchema.from_domain(
            item.schedule,
            target_title=item.target_title,
            section_title=item.section_title,
            journey_title=item.journey_title,
            has_flashcards=item.has_flashcards,
            has_quiz=item.has_quiz,
        )
        for item in summaries
    ]


@router.get(
    "/revision/targets/{target_type}/{target_id}/flashcards",
    response_model=list[FlashcardResponseSchema],
    status_code=status.HTTP_200_OK,
    summary="Retrieve persisted flashcards for a revision target",
)
def get_target_flashcards(
    target_type: TargetTypePath,
    target_id: TargetIdPath,
    rev_gen_service: Annotated[
        RevisionGenerationService, Depends(get_revision_generation_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[FlashcardResponseSchema]:
    """Retrieve user-owned flashcards for a topic or section revision target."""
    cards = rev_gen_service.get_flashcards(
        user_id=current_user.id or 1,
        target_type=target_type,
        target_id=target_id,
    )
    return [FlashcardResponseSchema.model_validate(c) for c in cards]


@router.post(
    "/revision/targets/{target_type}/{target_id}/flashcards/generate",
    response_model=list[FlashcardResponseSchema],
    status_code=status.HTTP_200_OK,
    summary="Generate or reuse flashcards for a revision target",
)
def generate_target_flashcards(
    target_type: TargetTypePath,
    target_id: TargetIdPath,
    rev_gen_service: Annotated[
        RevisionGenerationService, Depends(get_revision_generation_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
    payload: FlashcardGenerationRequestSchema = Body(
        default_factory=FlashcardGenerationRequestSchema
    ),
) -> list[FlashcardResponseSchema]:
    """Generate (or return cached) validated AI flashcards for a completed target."""
    cards = rev_gen_service.generate_flashcards(
        user_id=current_user.id or 1,
        target_type=target_type,
        target_id=target_id,
        flashcard_count=payload.flashcard_count,
        regenerate=payload.regenerate,
    )
    return [FlashcardResponseSchema.model_validate(c) for c in cards]


@router.get(
    "/revision/targets/{target_type}/{target_id}/quiz",
    response_model=AssessmentResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Retrieve the short MCQ revision quiz for a target",
)
def get_target_quiz(
    target_type: TargetTypePath,
    target_id: TargetIdPath,
    rev_gen_service: Annotated[
        RevisionGenerationService, Depends(get_revision_generation_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AssessmentResponseSchema:
    """Retrieve the persisted short MCQ revision quiz without exposing answers."""
    quiz = rev_gen_service.get_revision_quiz(
        user_id=current_user.id or 1,
        target_type=target_type,
        target_id=target_id,
    )
    if quiz is None:
        raise AssessmentNotFoundError(
            f"No revision quiz found for {target_type} {target_id}."
        )
    return AssessmentResponseSchema.model_validate(quiz)


@router.post(
    "/revision/targets/{target_type}/{target_id}/quiz/generate",
    response_model=AssessmentResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Generate or reuse the short MCQ revision quiz for a target",
)
def generate_target_quiz(
    target_type: TargetTypePath,
    target_id: TargetIdPath,
    rev_gen_service: Annotated[
        RevisionGenerationService, Depends(get_revision_generation_service)
    ],
    current_user: Annotated[User, Depends(get_current_user)],
    payload: RevisionQuizGenerationRequestSchema = Body(
        default_factory=RevisionQuizGenerationRequestSchema
    ),
) -> AssessmentResponseSchema:
    """Generate (or reuse cached) a validated short MCQ revision quiz without leaking answers."""
    quiz = rev_gen_service.generate_revision_quiz(
        user_id=current_user.id or 1,
        target_type=target_type,
        target_id=target_id,
        question_count=payload.question_count,
        difficulty=payload.difficulty,
        regenerate=payload.regenerate,
    )
    return AssessmentResponseSchema.model_validate(quiz)


@router.post(
    "/revision/targets/{target_type}/{target_id}/sessions",
    response_model=RevisionSessionResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Start (or resume) a revision session for a target",
)
def start_revision_session(
    target_type: TargetTypePath,
    target_id: TargetIdPath,
    session_service: Annotated[RevisionSessionService, Depends(get_revision_session_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> RevisionSessionResponseSchema:
    """Start a new revision session (or resume an active one) for a topic or section."""
    session, schedule = session_service.start_session(
        user_id=current_user.id or 1,
        target_type=target_type,
        target_id=target_id,
    )
    return RevisionSessionResponseSchema.from_domain(session, schedule)


@router.get(
    "/revision/sessions/{session_id}",
    response_model=RevisionSessionResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Retrieve a revision session by ID",
)
def get_revision_session(
    session_id: SessionIdPath,
    session_service: Annotated[RevisionSessionService, Depends(get_revision_session_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> RevisionSessionResponseSchema:
    """Retrieve an active or completed revision session belonging to the current user."""
    session, schedule = session_service.get_session(
        session_id=session_id,
        user_id=current_user.id or 1,
    )
    return RevisionSessionResponseSchema.from_domain(session, schedule)


@router.post(
    "/revision/sessions/{session_id}/flashcards/rate",
    response_model=RevisionSessionResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Submit flashcard recall ratings in an active revision session",
)
def submit_session_flashcard_ratings(
    session_id: SessionIdPath,
    payload: SubmitFlashcardRatingsRequestSchema,
    session_service: Annotated[RevisionSessionService, Depends(get_revision_session_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> RevisionSessionResponseSchema:
    """Record flashcard recall outcomes ('again', 'hard', 'good', 'easy') in a session."""
    session, schedule = session_service.submit_flashcard_ratings(
        session_id=session_id,
        user_id=current_user.id or 1,
        ratings=[(item.flashcard_id, item.outcome) for item in payload.ratings],
    )
    return RevisionSessionResponseSchema.from_domain(session, schedule)


@router.post(
    "/revision/sessions/{session_id}/quiz/submit",
    response_model=RevisionSessionQuizResultSchema,
    status_code=status.HTTP_200_OK,
    summary="Submit MCQ revision quiz answers for an active session",
)
def submit_session_quiz(
    session_id: SessionIdPath,
    payload: AttemptSubmitRequestSchema,
    session_service: Annotated[RevisionSessionService, Depends(get_revision_session_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> RevisionSessionQuizResultSchema:
    """Grade the target's revision MCQ quiz server-side and link score to the session."""
    from masar.application.schemas.assessment import AssessmentAttemptResultSchema

    attempt, assessment, session, schedule = session_service.submit_session_quiz(
        session_id=session_id,
        user_id=current_user.id or 1,
        answers=[(item.question_id, item.selected_option_index) for item in payload.answers],
    )
    return RevisionSessionQuizResultSchema(
        attempt_result=AssessmentAttemptResultSchema.from_domain(attempt, assessment),
        session=RevisionSessionResponseSchema.from_domain(session, schedule),
    )


@router.post(
    "/revision/sessions/{session_id}/complete",
    response_model=RevisionSessionCompletionResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Complete a revision session and update spaced repetition schedule",
)
def complete_revision_session(
    session_id: SessionIdPath,
    session_service: Annotated[RevisionSessionService, Depends(get_revision_session_service)],
    current_user: Annotated[User, Depends(get_current_user)],
    payload: CompleteRevisionSessionRequestSchema = Body(
        default_factory=CompleteRevisionSessionRequestSchema
    ),
) -> RevisionSessionCompletionResponseSchema:
    """Finalize session outcome, recalculate hidden schedule via FSRS, and mark due notices read."""
    session, schedule, record = session_service.complete_session(
        session_id=session_id,
        user_id=current_user.id or 1,
        explicit_outcome=payload.outcome,
    )
    return RevisionSessionCompletionResponseSchema(
        session=RevisionSessionResponseSchema.from_domain(session, schedule),
        review=ReviewRecordResponseSchema.from_domain(record),
        schedule=RevisionDueItemSchema.from_domain(schedule),
    )


@router.get(
    "/revision/targets/{target_type}/{target_id}/history",
    response_model=list[ReviewRecordResponseSchema],
    status_code=status.HTTP_200_OK,
    summary="Retrieve past completed reviews for a revision target",
)
def get_target_revision_history(
    target_type: TargetTypePath,
    target_id: TargetIdPath,
    revision_service: Annotated[RevisionService, Depends(get_revision_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[ReviewRecordResponseSchema]:
    """List past review outcomes for a user-owned target without exposing future due dates."""
    records = revision_service.get_review_history(
        user_id=current_user.id or 1,
        target_type=target_type,
        target_id=target_id,
    )
    return [ReviewRecordResponseSchema.from_domain(r) for r in records]
