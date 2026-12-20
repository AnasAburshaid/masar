"""In-memory repository implementation for topic assessments and attempts."""

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.domain.exceptions.assessment import AssessmentAttemptNotFoundError
from masar.domain.models.assessment import (
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    AttemptAnswer,
)


class InMemoryAssessmentRepository(AssessmentRepository):
    """Thread-safe in-memory storage adapter for Assessments and AssessmentAttempts."""

    def __init__(self) -> None:
        self._assessments: dict[int, Assessment] = {}
        self._attempts: dict[int, AssessmentAttempt] = {}
        self._next_assessment_id = 1
        self._next_question_id = 1
        self._next_attempt_id = 1
        self._next_answer_id = 1

    @staticmethod
    def _clone_question(q: AssessmentQuestion) -> AssessmentQuestion:
        return AssessmentQuestion(
            id=q.id,
            assessment_id=q.assessment_id,
            order_index=q.order_index,
            prompt=q.prompt,
            options=list(q.options),
            correct_option_index=q.correct_option_index,
            explanation=q.explanation,
            tested_concept=q.tested_concept,
            difficulty=q.difficulty,
        )

    @classmethod
    def _clone_assessment(cls, a: Assessment) -> Assessment:
        return Assessment(
            id=a.id,
            topic_id=a.topic_id,
            user_id=a.user_id,
            title=a.title,
            questions=[cls._clone_question(q) for q in a.questions],
            created_at=a.created_at,
            updated_at=a.updated_at,
        )

    @staticmethod
    def _clone_attempt(attempt: AssessmentAttempt) -> AssessmentAttempt:
        return AssessmentAttempt(
            id=attempt.id,
            assessment_id=attempt.assessment_id,
            user_id=attempt.user_id,
            answers=[
                AttemptAnswer(
                    id=ans.id,
                    attempt_id=ans.attempt_id,
                    question_id=ans.question_id,
                    selected_option_index=ans.selected_option_index,
                    is_correct=ans.is_correct,
                )
                for ans in attempt.answers
            ],
            score=attempt.score,
            total_questions=attempt.total_questions,
            percentage=attempt.percentage,
            passed=attempt.passed,
            status=attempt.status,
            created_at=attempt.created_at,
            submitted_at=attempt.submitted_at,
        )

    def add_assessment(self, assessment: Assessment) -> Assessment:
        stored = self._clone_assessment(assessment)
        if stored.id is None:
            stored.id = self._next_assessment_id
            self._next_assessment_id += 1

        for idx, q in enumerate(stored.questions):
            q.assessment_id = stored.id
            if q.order_index == 0 and idx > 0:
                q.order_index = idx
            if q.id is None:
                q.id = self._next_question_id
                self._next_question_id += 1

        self._assessments[stored.id] = stored
        return self._clone_assessment(stored)

    def get_assessment_by_id(self, assessment_id: int) -> Assessment | None:
        item = self._assessments.get(assessment_id)
        return self._clone_assessment(item) if item else None

    def list_assessments_by_topic(self, topic_id: int, user_id: int) -> list[Assessment]:
        items = [
            self._clone_assessment(a)
            for a in self._assessments.values()
            if a.topic_id == topic_id and a.user_id == user_id
        ]
        items.sort(key=lambda a: (a.created_at, a.id or 0), reverse=True)
        return items

    def list_assessments_by_user(self, user_id: int) -> list[Assessment]:
        items = [
            self._clone_assessment(a)
            for a in self._assessments.values()
            if a.user_id == user_id
        ]
        items.sort(key=lambda a: (a.created_at, a.id or 0), reverse=True)
        return items

    def delete_assessment(self, assessment_id: int) -> bool:
        if assessment_id not in self._assessments:
            return False
        del self._assessments[assessment_id]
        to_delete = [
            att_id
            for att_id, att in self._attempts.items()
            if att.assessment_id == assessment_id
        ]
        for att_id in to_delete:
            del self._attempts[att_id]
        return True

    def delete_assessments_by_topic(self, topic_id: int) -> int:
        deleted_ids = [
            aid for aid, item in self._assessments.items() if item.topic_id == topic_id
        ]
        if not deleted_ids:
            return 0
        deleted_set = set(deleted_ids)
        for aid in deleted_ids:
            del self._assessments[aid]
        to_delete = [
            att_id
            for att_id, att in self._attempts.items()
            if att.assessment_id in deleted_set
        ]
        for att_id in to_delete:
            del self._attempts[att_id]
        return len(deleted_ids)

    def add_attempt(self, attempt: AssessmentAttempt) -> AssessmentAttempt:
        stored = self._clone_attempt(attempt)
        if stored.id is None:
            stored.id = self._next_attempt_id
            self._next_attempt_id += 1

        for ans in stored.answers:
            ans.attempt_id = stored.id
            if ans.id is None:
                ans.id = self._next_answer_id
                self._next_answer_id += 1

        self._attempts[stored.id] = stored
        return self._clone_attempt(stored)

    def get_attempt_by_id(self, attempt_id: int) -> AssessmentAttempt | None:
        item = self._attempts.get(attempt_id)
        return self._clone_attempt(item) if item else None

    def update_attempt(self, attempt: AssessmentAttempt) -> AssessmentAttempt:
        if attempt.id is None or attempt.id not in self._attempts:
            raise AssessmentAttemptNotFoundError(
                f"Assessment attempt with ID {attempt.id} was not found."
            )
        stored = self._clone_attempt(attempt)
        assert stored.id is not None
        for ans in stored.answers:
            ans.attempt_id = stored.id
            if ans.id is None:
                ans.id = self._next_answer_id
                self._next_answer_id += 1
        self._attempts[stored.id] = stored
        return self._clone_attempt(stored)

    def list_attempts_by_assessment(
        self, assessment_id: int, user_id: int
    ) -> list[AssessmentAttempt]:
        items = [
            self._clone_attempt(att)
            for att in self._attempts.values()
            if att.assessment_id == assessment_id and att.user_id == user_id
        ]
        items.sort(key=lambda att: (att.created_at, att.id or 0), reverse=True)
        return items
