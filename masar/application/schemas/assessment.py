"""Pydantic validation schemas for AI-powered MCQ assessment generation."""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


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

    title: str = Field(..., min_length=1, max_length=200)
    questions: list[GeneratedQuestionSchema] = Field(..., min_length=1, max_length=20)
