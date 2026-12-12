"""Application service for assessment retrieval and attempt lifecycle management."""

from typing import Sequence

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions.assessment import (
    AssessmentAttemptNotFoundError,
    AssessmentNotFoundError,
    InvalidAssessmentDataError,
)
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.models.assessment import (
    Assessment,
    AssessmentAttempt,
    AttemptAnswer,
)


class AssessmentService:
    """Orchestrates topic assessment queries, attempt starts, server-side grading, and history."""

    def __init__(
        self,
        assessment_repository: AssessmentRepository,
        topic_service: TopicService | None = None,
    ) -> None:
        self._assessment_repository = assessment_repository
        self._topic_service = topic_service

    @staticmethod
    def _validate_positive_id(value: int, label: str) -> None:
        if isinstance(value, bool) or value <= 0:
            raise InvalidIdError(f"{label} must be a positive integer.")

    def get_assessment(self, assessment_id: int, user_id: int) -> Assessment:
        """Retrieve an assessment by ID after verifying ownership."""
        self._validate_positive_id(assessment_id, "Assessment ID")
        self._validate_positive_id(user_id, "User ID")

        assessment = self._assessment_repository.get_assessment_by_id(assessment_id)
        if assessment is None:
            raise AssessmentNotFoundError(
                f"Assessment with ID {assessment_id} was not found."
            )
        assessment.verify_ownership(user_id)
        return assessment

    def list_assessments_by_topic(self, topic_id: int, user_id: int) -> list[Assessment]:
        """List all assessments owned by a user for the specified topic."""
        self._validate_positive_id(topic_id, "Topic ID")
        self._validate_positive_id(user_id, "User ID")

        if self._topic_service is not None:
            self._topic_service.get_topic(topic_id, user_id=user_id)
        return self._assessment_repository.list_assessments_by_topic(topic_id, user_id)

    def list_assessments_by_user(self, user_id: int) -> list[Assessment]:
        """List all assessments owned by a user across topics."""
        self._validate_positive_id(user_id, "User ID")
        return self._assessment_repository.list_assessments_by_user(user_id)

    def delete_assessment(self, assessment_id: int, user_id: int) -> None:
        """Delete an assessment after enforcing ownership."""
        self.get_assessment(assessment_id, user_id=user_id)
        deleted = self._assessment_repository.delete_assessment(assessment_id)
        if not deleted:
            raise AssessmentNotFoundError(
                f"Assessment with ID {assessment_id} was not found."
            )

    def start_attempt(self, assessment_id: int, user_id: int) -> AssessmentAttempt:
        """Start a new in-progress attempt for an existing user-owned assessment."""
        assessment = self.get_assessment(assessment_id, user_id=user_id)
        attempt = AssessmentAttempt(
            assessment_id=assessment_id,
            user_id=user_id,
            answers=[],
            score=0,
            total_questions=assessment.total_questions,
            percentage=0.0,
            passed=False,
            status="in_progress",
            submitted_at=None,
        )
        return self._assessment_repository.add_attempt(attempt)

    def submit_attempt(
        self,
        attempt_id: int,
        user_id: int,
        answers: Sequence[tuple[int, int]],
    ) -> tuple[AssessmentAttempt, Assessment]:
        """Validate submitted answers, grade strictly server-side, and persist completion."""
        self._validate_positive_id(attempt_id, "Attempt ID")
        self._validate_positive_id(user_id, "User ID")

        attempt = self._assessment_repository.get_attempt_by_id(attempt_id)
        if attempt is None:
            raise AssessmentAttemptNotFoundError(
                f"Assessment attempt with ID {attempt_id} was not found."
            )
        attempt.verify_ownership(user_id)
        if attempt.status != "in_progress":
            raise InvalidAssessmentDataError(
                "Assessment attempt has already been submitted."
            )

        assessment = self.get_assessment(attempt.assessment_id, user_id=user_id)
        question_by_id = {
            q.id: q for q in assessment.questions if q.id is not None
        }
        if len(question_by_id) != len(assessment.questions):
            raise InvalidAssessmentDataError(
                "Assessment questions must be persisted before attempt submission."
            )

        submitted_map: dict[int, int] = {}
        for question_id, selected_option_index in answers:
            if isinstance(question_id, bool) or question_id <= 0:
                raise InvalidAssessmentDataError("Each answer must reference a positive question_id.")
            if question_id in submitted_map:
                raise InvalidAssessmentDataError(
                    f"Duplicate answer submitted for question ID {question_id}."
                )
            if question_id not in question_by_id:
                raise InvalidAssessmentDataError(
                    f"Question ID {question_id} does not belong to assessment {assessment.id}."
                )
            submitted_map[question_id] = selected_option_index

        if set(submitted_map.keys()) != set(question_by_id.keys()):
            raise InvalidAssessmentDataError(
                "All assessment questions must be answered before submission."
            )

        evaluated_answers: list[AttemptAnswer] = []
        for q in sorted(assessment.questions, key=lambda item: (item.order_index, item.id or 0)):
            assert q.id is not None
            selected = submitted_map[q.id]
            is_correct = q.is_correct_answer(selected)
            evaluated_answers.append(
                AttemptAnswer(
                    question_id=q.id,
                    selected_option_index=selected,
                    is_correct=is_correct,
                )
            )

        attempt.submit(evaluated_answers, total_questions=assessment.total_questions)
        updated_attempt = self._assessment_repository.update_attempt(attempt)
        return updated_attempt, assessment

    def get_attempt_result(
        self, attempt_id: int, user_id: int
    ) -> tuple[AssessmentAttempt, Assessment]:
        """Retrieve an attempt and its parent assessment after enforcing ownership."""
        self._validate_positive_id(attempt_id, "Attempt ID")
        self._validate_positive_id(user_id, "User ID")

        attempt = self._assessment_repository.get_attempt_by_id(attempt_id)
        if attempt is None:
            raise AssessmentAttemptNotFoundError(
                f"Assessment attempt with ID {attempt_id} was not found."
            )
        attempt.verify_ownership(user_id)
        assessment = self.get_assessment(attempt.assessment_id, user_id=user_id)
        return attempt, assessment

    def list_attempts(
        self, assessment_id: int, user_id: int
    ) -> list[AssessmentAttempt]:
        """List all attempts by the owning user for a given assessment."""
        self.get_assessment(assessment_id, user_id=user_id)
        return self._assessment_repository.list_attempts_by_assessment(
            assessment_id, user_id
        )
