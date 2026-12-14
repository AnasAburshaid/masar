"""Pydantic validation and response schemas for revision scheduling and reviews.

User-facing response DTOs intentionally omit future revision dates
(``next_review_at`` / ``scheduled_for`` / future interval days) so the adaptive
schedule stays hidden behind normal APIs.
"""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from masar.domain.models.revision import Flashcard, ReviewRecord, RevisionSchedule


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
    state: str
    is_due: bool
    repetitions: int
    lapses: int
    last_reviewed_at: datetime | None = None

    @classmethod
    def from_domain(
        cls,
        schedule: RevisionSchedule,
        *,
        as_of: datetime | None = None,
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
            state=schedule.state,
            is_due=schedule.is_due(as_of),
            repetitions=schedule.repetitions,
            lapses=schedule.lapses,
            last_reviewed_at=schedule.last_reviewed_at,
        )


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
