"""Domain models for topic-based MCQ assessments and user attempts."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import ClassVar

from masar.domain.exceptions.assessment import (
    AssessmentAccessDeniedError,
    InvalidAssessmentDataError,
)
from masar.domain.exceptions.base import EmptyFieldError, FieldLengthError, InvalidIdError


@dataclass
class AssessmentQuestion:
    """Represents a single 4-option multiple-choice question inside an Assessment."""

    prompt: str
    options: list[str]
    correct_option_index: int
    explanation: str
    tested_concept: str
    difficulty: str = "medium"
    order_index: int = 0
    assessment_id: int | None = None
    id: int | None = None

    REQUIRED_OPTIONS_COUNT: ClassVar[int] = 4
    MAX_PROMPT_LENGTH: ClassVar[int] = 1000
    MAX_EXPLANATION_LENGTH: ClassVar[int] = 2000
    MAX_CONCEPT_LENGTH: ClassVar[int] = 200
    VALID_DIFFICULTIES: ClassVar[frozenset[str]] = frozenset({"easy", "medium", "hard"})
    DEFAULT_DIFFICULTY: ClassVar[str] = "medium"

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate question structure, option count, answer bounds, and explanations."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Question ID must be a positive integer.")
        if self.assessment_id is not None and self.assessment_id <= 0:
            raise InvalidIdError("Assessment ID must be a positive integer.")
        if self.order_index < 0:
            raise InvalidAssessmentDataError("Question order index cannot be negative.")

        if not self.prompt or not self.prompt.strip():
            raise EmptyFieldError("Question prompt cannot be empty.")
        self.prompt = self.prompt.strip()
        if len(self.prompt) > self.MAX_PROMPT_LENGTH:
            raise FieldLengthError(
                f"Question prompt cannot exceed {self.MAX_PROMPT_LENGTH} characters."
            )

        if not isinstance(self.options, list) or len(self.options) != self.REQUIRED_OPTIONS_COUNT:
            raise InvalidAssessmentDataError(
                f"MCQ question must have exactly {self.REQUIRED_OPTIONS_COUNT} options."
            )
        cleaned_options: list[str] = []
        for opt in self.options:
            if not isinstance(opt, str) or not opt.strip():
                raise InvalidAssessmentDataError("Every MCQ option must be a non-empty string.")
            cleaned_options.append(opt.strip())
        self.options = cleaned_options

        if (
            isinstance(self.correct_option_index, bool)
            or not isinstance(self.correct_option_index, int)
            or not (0 <= self.correct_option_index < self.REQUIRED_OPTIONS_COUNT)
        ):
            raise InvalidAssessmentDataError(
                "correct_option_index must be an integer between 0 and 3."
            )

        if not self.explanation or not self.explanation.strip():
            raise EmptyFieldError("Question explanation cannot be empty.")
        self.explanation = self.explanation.strip()
        if len(self.explanation) > self.MAX_EXPLANATION_LENGTH:
            raise FieldLengthError(
                f"Question explanation cannot exceed {self.MAX_EXPLANATION_LENGTH} characters."
            )

        if not self.tested_concept or not self.tested_concept.strip():
            raise EmptyFieldError("Tested concept cannot be empty.")
        self.tested_concept = self.tested_concept.strip()
        if len(self.tested_concept) > self.MAX_CONCEPT_LENGTH:
            raise FieldLengthError(
                f"Tested concept cannot exceed {self.MAX_CONCEPT_LENGTH} characters."
            )

        if not isinstance(self.difficulty, str) or not self.difficulty.strip():
            raise InvalidAssessmentDataError(
                f"Question difficulty must be one of {sorted(self.VALID_DIFFICULTIES)}."
            )
        normalized_difficulty = self.difficulty.strip().lower()
        if normalized_difficulty not in self.VALID_DIFFICULTIES:
            raise InvalidAssessmentDataError(
                f"Question difficulty must be one of {sorted(self.VALID_DIFFICULTIES)}."
            )
        self.difficulty = normalized_difficulty

    def is_correct_answer(self, selected_option_index: int) -> bool:
        """Check whether the given option index matches the correct answer."""
        if (
            isinstance(selected_option_index, bool)
            or not isinstance(selected_option_index, int)
            or not (0 <= selected_option_index < self.REQUIRED_OPTIONS_COUNT)
        ):
            raise InvalidAssessmentDataError(
                "selected_option_index must be an integer between 0 and 3."
            )
        return selected_option_index == self.correct_option_index


@dataclass
class Assessment:
    """Represents a user-owned MCQ assessment tied to a learning topic."""

    topic_id: int
    user_id: int
    title: str
    questions: list[AssessmentQuestion]
    id: int | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    MAX_TITLE_LENGTH: ClassVar[int] = 200

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate assessment ownership, title, and non-empty question set."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("Assessment ID must be a positive integer.")
        if self.topic_id <= 0:
            raise InvalidIdError("Topic ID must be a positive integer.")
        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")

        if not self.title or not self.title.strip():
            raise EmptyFieldError("Assessment title cannot be empty.")
        self.title = self.title.strip()
        if len(self.title) > self.MAX_TITLE_LENGTH:
            raise FieldLengthError(
                f"Assessment title cannot exceed {self.MAX_TITLE_LENGTH} characters."
            )

        if not isinstance(self.questions, list) or not self.questions:
            raise InvalidAssessmentDataError("Assessment must contain at least one question.")

    @property
    def total_questions(self) -> int:
        """Return total number of questions in this assessment."""
        return len(self.questions)

    def verify_ownership(self, user_id: int) -> None:
        """Ensure this assessment belongs to the specified user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.user_id != user_id:
            raise AssessmentAccessDeniedError(
                "Access denied: this assessment belongs to another user."
            )


@dataclass
class AttemptAnswer:
    """Represents a user's selected answer to one assessment question during an attempt."""

    question_id: int
    selected_option_index: int
    is_correct: bool
    id: int | None = None
    attempt_id: int | None = None

    def __post_init__(self) -> None:
        self.validate()

    def validate(self) -> None:
        """Validate answer foreign references and option selection bounds."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("AttemptAnswer ID must be a positive integer.")
        if self.attempt_id is not None and self.attempt_id <= 0:
            raise InvalidIdError("Attempt ID must be a positive integer.")
        if self.question_id <= 0:
            raise InvalidIdError("Question ID must be a positive integer.")
        if (
            isinstance(self.selected_option_index, bool)
            or not isinstance(self.selected_option_index, int)
            or not (0 <= self.selected_option_index < AssessmentQuestion.REQUIRED_OPTIONS_COUNT)
        ):
            raise InvalidAssessmentDataError(
                "selected_option_index must be an integer between 0 and 3."
            )


@dataclass
class AssessmentAttempt:
    """Represents one user attempt at completing a topic assessment."""

    assessment_id: int
    user_id: int
    answers: list[AttemptAnswer] = field(default_factory=list)
    score: int = 0
    total_questions: int = 0
    percentage: float = 0.0
    passed: bool = False
    status: str = "completed"
    id: int | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    submitted_at: datetime | None = None

    VALID_STATUSES: ClassVar[set[str]] = {"in_progress", "completed"}
    PASSING_PERCENTAGE: ClassVar[float] = 70.0

    def __post_init__(self) -> None:
        self.validate()
        if self.status == "completed" and self.submitted_at is None:
            self.submitted_at = self.created_at

    def validate(self) -> None:
        """Validate attempt references, score bounds, percentage range, and status."""
        if self.id is not None and self.id <= 0:
            raise InvalidIdError("AssessmentAttempt ID must be a positive integer.")
        if self.assessment_id <= 0:
            raise InvalidIdError("Assessment ID must be a positive integer.")
        if self.user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if not isinstance(self.answers, list):
            raise InvalidAssessmentDataError("Attempt answers must be a list.")

        if self.total_questions < 0:
            raise InvalidAssessmentDataError("total_questions cannot be negative.")
        if self.score < 0 or self.score > self.total_questions:
            raise InvalidAssessmentDataError(
                "Attempt score must be between 0 and total_questions."
            )
        if self.percentage < 0.0 or self.percentage > 100.0:
            raise InvalidAssessmentDataError("Attempt percentage must be between 0.0 and 100.0.")

        clean_status = self.status.strip().lower()
        if clean_status not in self.VALID_STATUSES:
            raise InvalidAssessmentDataError(
                f"Invalid attempt status '{self.status}'. Must be one of: {sorted(self.VALID_STATUSES)}"
            )
        self.status = clean_status

    def verify_ownership(self, user_id: int) -> None:
        """Ensure this attempt belongs to the specified user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        if self.user_id != user_id:
            raise AssessmentAccessDeniedError(
                "Access denied: this assessment attempt belongs to another user."
            )

    def submit(self, answers: list[AttemptAnswer], total_questions: int) -> None:
        """Transition an in-progress attempt to completed and compute server-side score."""
        if self.status != "in_progress":
            raise InvalidAssessmentDataError("Assessment attempt has already been submitted.")
        if total_questions <= 0:
            raise InvalidAssessmentDataError("Assessment must contain at least one question.")

        correct_count = sum(1 for ans in answers if ans.is_correct)
        percentage = round((correct_count / total_questions) * 100.0, 2)

        self.answers = list(answers)
        self.total_questions = total_questions
        self.score = correct_count
        self.percentage = percentage
        self.passed = percentage >= self.PASSING_PERCENTAGE
        self.status = "completed"
        self.submitted_at = datetime.now(timezone.utc)
        self.validate()
