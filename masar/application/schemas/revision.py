"""Pydantic validation and response schemas for revision scheduling and reviews.

User-facing response DTOs intentionally omit future revision dates
(``next_review_at`` / ``scheduled_for`` / future interval days) so the adaptive
schedule stays hidden behind normal APIs.
"""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from masar.application.schemas.assessment import AssessmentAttemptResultSchema
from masar.domain.models.revision import Flashcard, ReviewRecord, RevisionSchedule
from masar.domain.models.revision_session import RevisionSession


class FlashcardGenerationRequestSchema(BaseModel):
    """Validated parameters for generating revision flashcards."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    flashcard_count: int = Field(default=5, ge=1, le=15)
    regenerate: bool = Field(default=False)

    @field_validator("flashcard_count", mode="before")
    @classmethod
    def _reject_bool_flashcard_count(cls, value: Any) -> Any:
        if isinstance(value, bool):
            raise ValueError("flashcard_count must be an integer, not a boolean.")
        return value


class GeneratedFlashcardItemSchema(BaseModel):
    """Strict structured output schema for a single AI-generated flashcard."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    front: str = Field(..., min_length=1, max_length=Flashcard.MAX_FRONT_LENGTH)
    back: str = Field(..., min_length=1, max_length=Flashcard.MAX_BACK_LENGTH)
    topic_id: int | None = Field(default=None, gt=0)

    @field_validator("topic_id", mode="before")
    @classmethod
    def _reject_bool_topic_id(cls, value: Any) -> Any:
        if isinstance(value, bool):
            raise ValueError("topic_id must be an integer, not a boolean.")
        return value


class GeneratedFlashcardsSchema(BaseModel):
    """Strict structured output schema for a generated flashcard set."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    status: Literal["ok"] = "ok"
    flashcards: list[GeneratedFlashcardItemSchema] = Field(..., min_length=1, max_length=15)

    @field_validator("flashcards")
    @classmethod
    def _validate_distinct_fronts(
        cls, value: list[GeneratedFlashcardItemSchema]
    ) -> list[GeneratedFlashcardItemSchema]:
        seen: set[str] = set()
        for card in value:
            key = card.front.strip().lower()
            if key in seen:
                raise ValueError("Generated flashcards must have distinct prompts on the front.")
            seen.add(key)
        return value


class FlashcardResponseSchema(BaseModel):
    """User-facing flashcard response DTO (without exposing future review dates)."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    schedule_id: int
    topic_id: int | None = None
    front: str
    back: str
    created_at: datetime


class RevisionQuizGenerationRequestSchema(BaseModel):
    """Validated parameters for generating a short MCQ revision quiz."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    question_count: int = Field(default=3, ge=1, le=10)
    difficulty: Literal["easy", "medium", "hard"] = Field(default="medium")
    regenerate: bool = Field(default=False)

    @field_validator("question_count", mode="before")
    @classmethod
    def _reject_bool_question_count(cls, value: Any) -> Any:
        if isinstance(value, bool):
            raise ValueError("question_count must be an integer, not a boolean.")
        return value

    @field_validator("difficulty", mode="before")
    @classmethod
    def _normalize_difficulty(cls, value: Any) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("difficulty must be one of 'easy', 'medium', or 'hard'.")
        return value.strip().lower()


class ReviewSubmissionSchema(BaseModel):
    """Input payload for completing a revision review."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    outcome: Literal["again", "hard", "good", "easy"]
    score_percentage: float | None = Field(default=None, ge=0.0, le=100.0)
    assessment_attempt_id: int | None = Field(default=None, gt=0)

    @field_validator("outcome", mode="before")
    @classmethod
    def _normalize_outcome(cls, value: Any) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("outcome must be one of 'again', 'hard', 'good', or 'easy'.")
        return value.strip().lower()

    @field_validator("assessment_attempt_id", mode="before")
    @classmethod
    def _reject_bool_attempt_id(cls, value: Any) -> Any:
        if isinstance(value, bool):
            raise ValueError("assessment_attempt_id must be an integer, not a boolean.")
        return value


class RevisionDueItemSchema(BaseModel):
    """User-facing summary of a revision target without exposing future due dates."""

    model_config = ConfigDict(extra="forbid")

    schedule_id: int
    journey_id: int
    target_type: Literal["topic", "section"]
    target_id: int
    target_title: str = ""
    section_title: str | None = None
    journey_title: str = ""
    state: str
    is_due: bool
    repetitions: int
    lapses: int
    last_reviewed_at: datetime | None = None
    has_flashcards: bool = False
    has_quiz: bool = False

    @classmethod
    def from_domain(
        cls,
        schedule: RevisionSchedule,
        *,
        as_of: datetime | None = None,
        target_title: str = "",
        section_title: str | None = None,
        journey_title: str = "",
        has_flashcards: bool = False,
        has_quiz: bool | None = None,
    ) -> "RevisionDueItemSchema":
        """Map a domain RevisionSchedule safely while hiding future review dates."""
        target_type: Literal["topic", "section"] = (
            "topic" if schedule.target_type == "topic" else "section"
        )
        return cls(
            schedule_id=schedule.id or 0,
            journey_id=schedule.journey_id,
            target_type=target_type,
            target_id=schedule.target_id,
            target_title=target_title,
            section_title=section_title,
            journey_title=journey_title,
            state=schedule.state,
            is_due=schedule.is_due(as_of),
            repetitions=schedule.repetitions,
            lapses=schedule.lapses,
            last_reviewed_at=schedule.last_reviewed_at,
            has_flashcards=has_flashcards,
            has_quiz=(schedule.revision_assessment_id is not None)
            if has_quiz is None
            else has_quiz,
        )


class FlashcardRatingItemSchema(BaseModel):
    """Recall rating for a single flashcard inside a revision session."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    flashcard_id: int = Field(..., gt=0)
    outcome: Literal["again", "hard", "good", "easy"]

    @field_validator("flashcard_id", mode="before")
    @classmethod
    def _reject_bool_card_id(cls, value: Any) -> Any:
        if isinstance(value, bool):
            raise ValueError("flashcard_id must be an integer, not a boolean.")
        return value

    @field_validator("outcome", mode="before")
    @classmethod
    def _normalize_card_outcome(cls, value: Any) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("outcome must be one of 'again', 'hard', 'good', or 'easy'.")
        return value.strip().lower()


class SubmitFlashcardRatingsRequestSchema(BaseModel):
    """Payload submitting one or more flashcard recall ratings in a session."""

    model_config = ConfigDict(extra="forbid")

    ratings: list[FlashcardRatingItemSchema] = Field(..., min_length=1, max_length=50)


class CompleteRevisionSessionRequestSchema(BaseModel):
    """Optional overrides when completing an active revision session."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    outcome: Literal["again", "hard", "good", "easy"] | None = None

    @field_validator("outcome", mode="before")
    @classmethod
    def _normalize_optional_outcome(cls, value: Any) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str) or not value.strip():
            raise ValueError("outcome must be one of 'again', 'hard', 'good', or 'easy'.")
        return value.strip().lower()


class RevisionSessionResponseSchema(BaseModel):
    """User-facing representation of an active or completed revision session."""

    model_config = ConfigDict(extra="forbid")

    id: int
    schedule_id: int
    target_type: Literal["topic", "section"]
    target_id: int
    status: str
    flashcard_ratings: dict[int, str]
    assessment_attempt_id: int | None = None
    final_outcome: str | None = None
    score_percentage: float | None = None
    started_at: datetime
    completed_at: datetime | None = None

    @classmethod
    def from_domain(
        cls,
        session: RevisionSession,
        schedule: RevisionSchedule,
    ) -> "RevisionSessionResponseSchema":
        """Map session + target type cleanly while omitting future schedule dates."""
        target_type: Literal["topic", "section"] = (
            "topic" if schedule.target_type == "topic" else "section"
        )
        return cls(
            id=session.id or 0,
            schedule_id=session.schedule_id,
            target_type=target_type,
            target_id=schedule.target_id,
            status=session.status,
            flashcard_ratings=dict(session.flashcard_ratings),
            assessment_attempt_id=session.assessment_attempt_id,
            final_outcome=session.final_outcome,
            score_percentage=session.score_percentage,
            started_at=session.started_at,
            completed_at=session.completed_at,
        )


class RevisionSessionQuizResultSchema(BaseModel):
    """Response when submitting the MCQ revision quiz inside an active session."""

    model_config = ConfigDict(extra="forbid")

    attempt_result: AssessmentAttemptResultSchema
    session: RevisionSessionResponseSchema


class RevisionSessionCompletionResponseSchema(BaseModel):
    """Result returned after completing a revision session (no future due date leaked)."""

    model_config = ConfigDict(extra="forbid")

    session: RevisionSessionResponseSchema
    review: "ReviewRecordResponseSchema"
    schedule: RevisionDueItemSchema


class ReviewRecordResponseSchema(BaseModel):
    """User-facing history entry for a completed review without exposing future dates."""

    model_config = ConfigDict(extra="forbid")

    id: int
    schedule_id: int
    outcome: Literal["again", "hard", "good", "easy"]
    previous_state: str
    new_state: str
    score_percentage: float | None = None
    assessment_attempt_id: int | None = None
    reviewed_at: datetime

    @classmethod
    def from_domain(cls, record: ReviewRecord) -> "ReviewRecordResponseSchema":
        """Map a domain ReviewRecord safely without exposing internal scheduling fields."""
        outcome: Literal["again", "hard", "good", "easy"] = (
            record.outcome  # type: ignore[assignment]
        )
        return cls(
            id=record.id or 0,
            schedule_id=record.schedule_id,
            outcome=outcome,
            previous_state=record.previous_state,
            new_state=record.new_state,
            score_percentage=record.score_percentage,
            assessment_attempt_id=record.assessment_attempt_id,
            reviewed_at=record.reviewed_at,
        )
