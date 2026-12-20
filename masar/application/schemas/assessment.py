"""Pydantic validation schemas for AI-powered MCQ assessment generation and REST API DTOs."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from masar.domain.models.assessment import Assessment, AssessmentAttempt


class AssessmentGenerationRequestSchema(BaseModel):
    """Validated generation parameters for a topic-based MCQ assessment."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    question_count: int = Field(default=5, ge=1, le=20)
    difficulty: Literal["easy", "medium", "hard"] = Field(default="medium")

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


class GeneratedQuestionSchema(BaseModel):
    """Strict structured output schema for a single AI-generated MCQ question."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    prompt: str = Field(..., min_length=1, max_length=1000)
    options: list[str] = Field(..., min_length=4, max_length=4)
    correct_option_index: int = Field(..., ge=0, le=3)
    explanation: str = Field(..., min_length=1, max_length=2000)
    tested_concept: str = Field(..., min_length=1, max_length=200)
    difficulty: Literal["easy", "medium", "hard"]

    @field_validator("correct_option_index", mode="before")
    @classmethod
    def _reject_bool_option_index(cls, value: Any) -> Any:
        if isinstance(value, bool):
            raise ValueError("correct_option_index must be an integer, not a boolean.")
        return value

    @field_validator("options")
    @classmethod
    def _validate_options(cls, value: list[str]) -> list[str]:
        if len(value) != 4:
            raise ValueError("Each MCQ question must have exactly 4 options.")
        cleaned: list[str] = []
        for option in value:
            if not isinstance(option, str) or not option.strip():
                raise ValueError("Each MCQ option must be a non-empty string.")
            cleaned.append(option.strip())
        if len({opt.lower() for opt in cleaned}) != 4:
            raise ValueError("MCQ options must be 4 distinct choices.")
        return cleaned

    @field_validator("difficulty", mode="before")
    @classmethod
    def _normalize_question_difficulty(cls, value: Any) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Question difficulty must be one of 'easy', 'medium', or 'hard'.")
        return value.strip().lower()


class GeneratedAssessmentSchema(BaseModel):
    """Strict structured output schema for the complete generated MCQ assessment."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    status: Literal["ok"] = "ok"
    title: str = Field(..., min_length=1, max_length=200)
    questions: list[GeneratedQuestionSchema] = Field(..., min_length=1, max_length=20)


class InsufficientContextAssessmentSchema(BaseModel):
    """Structured AI response returned when topic context is insufficient, ambiguous, or conflicting."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="ignore")

    status: Literal["insufficient_context"]
    message: str = Field(default="", max_length=1000)


class AssessmentQuestionPublicSchema(BaseModel):
    """Public MCQ question representation without exposing correct answers or explanations."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    order_index: int
    prompt: str
    options: list[str]
    tested_concept: str
    difficulty: str


class AssessmentResponseSchema(BaseModel):
    """Serialized topic assessment returned before or during attempts (no answer leakage)."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    topic_id: int
    user_id: int
    title: str
    total_questions: int
    questions: list[AssessmentQuestionPublicSchema]
    created_at: datetime
    updated_at: datetime


class AttemptAnswerInputSchema(BaseModel):
    """Input answer for one MCQ question in a submitted attempt."""

    model_config = ConfigDict(extra="forbid")

    question_id: int = Field(..., gt=0)
    selected_option_index: int = Field(..., ge=0, le=3)

    @field_validator("question_id", "selected_option_index", mode="before")
    @classmethod
    def _reject_booleans(cls, value: Any) -> Any:
        if isinstance(value, bool):
            raise ValueError("Value must be an integer, not a boolean.")
        return value


class AttemptSubmitRequestSchema(BaseModel):
    """Payload submitting answers for all questions in an assessment attempt."""

    model_config = ConfigDict(extra="forbid")

    answers: list[AttemptAnswerInputSchema] = Field(..., min_length=1)


class AssessmentAttemptSummarySchema(BaseModel):
    """Attempt metadata and score summary for starting and listing attempts."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    assessment_id: int
    user_id: int
    score: int
    total_questions: int
    percentage: float
    passed: bool
    status: str
    created_at: datetime
    submitted_at: datetime | None = None


class AttemptQuestionResultSchema(BaseModel):
    """Detailed per-question feedback revealed only after attempt submission."""

    model_config = ConfigDict(extra="forbid")

    question_id: int
    order_index: int
    prompt: str
    options: list[str]
    tested_concept: str
    difficulty: str
    selected_option_index: int
    correct_option_index: int
    is_correct: bool
    explanation: str


class AssessmentAttemptResultSchema(AssessmentAttemptSummarySchema):
    """Detailed assessment attempt result; reveals answers only when completed."""

    results: list[AttemptQuestionResultSchema] = Field(default_factory=list)

    @classmethod
    def from_domain(
        cls,
        attempt: AssessmentAttempt,
        assessment: Assessment,
    ) -> "AssessmentAttemptResultSchema":
        """Map domain AssessmentAttempt and Assessment safely, gating answers until completed."""
        question_by_id = {q.id: q for q in assessment.questions if q.id is not None}
        results: list[AttemptQuestionResultSchema] = []

        if attempt.status == "completed":
            answer_by_q = {ans.question_id: ans for ans in attempt.answers}
            for q in sorted(assessment.questions, key=lambda item: (item.order_index, item.id or 0)):
                if q.id is None or q.id not in answer_by_q:
                    continue
                ans = answer_by_q[q.id]
                results.append(
                    AttemptQuestionResultSchema(
                        question_id=q.id,
                        order_index=q.order_index,
                        prompt=q.prompt,
                        options=list(q.options),
                        tested_concept=q.tested_concept,
                        difficulty=q.difficulty,
                        selected_option_index=ans.selected_option_index,
                        correct_option_index=q.correct_option_index,
                        is_correct=ans.is_correct,
                        explanation=q.explanation,
                    )
                )

        return cls(
            id=attempt.id or 0,
            assessment_id=attempt.assessment_id,
            user_id=attempt.user_id,
            score=attempt.score,
            total_questions=attempt.total_questions,
            percentage=attempt.percentage,
            passed=attempt.passed,
            status=attempt.status,
            created_at=attempt.created_at,
            submitted_at=attempt.submitted_at,
            results=results,
        )


class AssessmentLibraryItemSchema(BaseModel):
    """Saved assessment enriched with associated topic, phase, journey, and latest attempt."""

    model_config = ConfigDict(extra="forbid")

    id: int
    topic_id: int
    topic_title: str
    section_id: int
    section_title: str
    journey_id: int
    journey_title: str
    user_id: int
    title: str
    total_questions: int
    completed_attempts_count: int
    latest_attempt: AssessmentAttemptSummarySchema | None = None
    created_at: datetime
    updated_at: datetime


class AssessmentRecentAttemptItemSchema(BaseModel):
    """Completed attempt entry paired with parent assessment and topic hierarchy labels."""

    model_config = ConfigDict(extra="forbid")

    attempt: AssessmentAttemptSummarySchema
    assessment_id: int
    assessment_title: str
    topic_id: int
    topic_title: str
    section_title: str
    journey_id: int
    journey_title: str


class AssessmentLibraryOverviewSchema(BaseModel):
    """Aggregated Assessments Library response eliminating N+1 attempt lookups."""

    model_config = ConfigDict(extra="forbid")

    assessments: list[AssessmentLibraryItemSchema] = Field(default_factory=list)
    recent_attempts: list[AssessmentRecentAttemptItemSchema] = Field(default_factory=list)
