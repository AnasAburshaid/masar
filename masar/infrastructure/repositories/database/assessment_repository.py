"""SQLAlchemy repository implementation for topic assessments and attempts."""

import json
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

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
from masar.infrastructure.database.models import (
    AssessmentAttemptModel,
    AssessmentModel,
    AssessmentQuestionModel,
    AttemptAnswerModel,
)


class SqlAssessmentRepository(AssessmentRepository):
    """SQLAlchemy persistence adapter for Assessments and AssessmentAttempts."""

    def __init__(self, session: Session) -> None:
        self._session = session

    @staticmethod
    def _to_question_entity(model: AssessmentQuestionModel) -> AssessmentQuestion:
        raw_options = json.loads(model.options_json) if model.options_json else []
        return AssessmentQuestion(
            id=model.id,
            assessment_id=model.assessment_id,
            order_index=model.order_index,
            prompt=model.prompt,
            options=[str(o) for o in raw_options],
            correct_option_index=model.correct_option_index,
            explanation=model.explanation,
            tested_concept=model.tested_concept,
            difficulty=model.difficulty,
        )

    @classmethod
    def _to_assessment_entity(cls, model: AssessmentModel) -> Assessment:
        sorted_questions = sorted(model.questions, key=lambda q: (q.order_index, q.id))
        return Assessment(
            id=model.id,
            topic_id=model.topic_id,
            user_id=model.user_id,
            title=model.title,
            questions=[cls._to_question_entity(q) for q in sorted_questions],
            created_at=model.created_at,
            updated_at=model.updated_at,
        )

    @staticmethod
    def _to_answer_entity(model: AttemptAnswerModel) -> AttemptAnswer:
        return AttemptAnswer(
            id=model.id,
            attempt_id=model.attempt_id,
            question_id=model.question_id,
            selected_option_index=model.selected_option_index,
            is_correct=model.is_correct,
        )

    @classmethod
    def _to_attempt_entity(cls, model: AssessmentAttemptModel) -> AssessmentAttempt:
        sorted_answers = sorted(model.answers, key=lambda a: a.id)
        return AssessmentAttempt(
            id=model.id,
            assessment_id=model.assessment_id,
            user_id=model.user_id,
            answers=[cls._to_answer_entity(a) for a in sorted_answers],
            score=model.score,
            total_questions=model.total_questions,
            percentage=model.percentage,
            passed=model.passed,
            status=model.status,
            created_at=model.created_at,
            submitted_at=model.submitted_at,
        )

    def add_assessment(self, assessment: Assessment) -> Assessment:
        model = AssessmentModel(
            topic_id=assessment.topic_id,
            user_id=assessment.user_id,
            title=assessment.title,
            created_at=assessment.created_at,
            updated_at=assessment.updated_at,
        )
        for idx, q in enumerate(assessment.questions):
            model.questions.append(
                AssessmentQuestionModel(
                    order_index=q.order_index if q.order_index != 0 or idx == 0 else idx,
                    prompt=q.prompt,
                    options_json=json.dumps(list(q.options)),
                    correct_option_index=q.correct_option_index,
                    explanation=q.explanation,
                    tested_concept=q.tested_concept,
                    difficulty=q.difficulty,
                )
            )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_assessment_entity(model)

    def get_assessment_by_id(self, assessment_id: int) -> Assessment | None:
        stmt = (
            select(AssessmentModel)
            .options(selectinload(AssessmentModel.questions))
            .where(AssessmentModel.id == assessment_id)
        )
        model = self._session.scalars(stmt).first()
        return self._to_assessment_entity(model) if model else None

    def list_assessments_by_topic(self, topic_id: int, user_id: int) -> list[Assessment]:
        stmt = (
            select(AssessmentModel)
            .options(selectinload(AssessmentModel.questions))
            .where(
                AssessmentModel.topic_id == topic_id,
                AssessmentModel.user_id == user_id,
            )
            .order_by(AssessmentModel.created_at.desc(), AssessmentModel.id.desc())
        )
        models = self._session.scalars(stmt).all()
        return [self._to_assessment_entity(m) for m in models]

    def list_assessments_by_topics(
        self, topic_ids: list[int], user_id: int
    ) -> list[Assessment]:
        unique_ids = list(dict.fromkeys(topic_ids))
        if not unique_ids:
            return []
        stmt = (
            select(AssessmentModel)
            .options(selectinload(AssessmentModel.questions))
            .where(
                AssessmentModel.topic_id.in_(unique_ids),
                AssessmentModel.user_id == user_id,
            )
            .order_by(AssessmentModel.created_at.desc(), AssessmentModel.id.desc())
        )
        models = self._session.scalars(stmt).all()
        return [self._to_assessment_entity(m) for m in models]

    def list_assessments_by_user(self, user_id: int) -> list[Assessment]:
        stmt = (
            select(AssessmentModel)
            .options(selectinload(AssessmentModel.questions))
            .where(AssessmentModel.user_id == user_id)
            .order_by(AssessmentModel.created_at.desc(), AssessmentModel.id.desc())
        )
        models = self._session.scalars(stmt).all()
        return [self._to_assessment_entity(m) for m in models]

    def delete_assessment(self, assessment_id: int) -> bool:
        stmt = (
            select(AssessmentModel)
            .options(
                selectinload(AssessmentModel.questions),
                selectinload(AssessmentModel.attempts).selectinload(
                    AssessmentAttemptModel.answers
                ),
            )
            .where(AssessmentModel.id == assessment_id)
        )
        model = self._session.scalars(stmt).first()
        if model is None:
            return False
        self._session.delete(model)
        self._session.commit()
        return True

    def delete_assessments_by_topic(self, topic_id: int) -> int:
        stmt = (
            select(AssessmentModel)
            .options(
                selectinload(AssessmentModel.questions),
                selectinload(AssessmentModel.attempts).selectinload(
                    AssessmentAttemptModel.answers
                ),
            )
            .where(AssessmentModel.topic_id == topic_id)
        )
        models = self._session.scalars(stmt).all()
        if not models:
            return 0
        for model in models:
            self._session.delete(model)
        self._session.commit()
        return len(models)

    def add_attempt(self, attempt: AssessmentAttempt) -> AssessmentAttempt:
        model = AssessmentAttemptModel(
            assessment_id=attempt.assessment_id,
            user_id=attempt.user_id,
            score=attempt.score,
            total_questions=attempt.total_questions,
            percentage=attempt.percentage,
            passed=attempt.passed,
            status=attempt.status,
            created_at=attempt.created_at,
            submitted_at=attempt.submitted_at,
        )
        for ans in attempt.answers:
            model.answers.append(
                AttemptAnswerModel(
                    question_id=ans.question_id,
                    selected_option_index=ans.selected_option_index,
                    is_correct=ans.is_correct,
                )
            )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_attempt_entity(model)

    def get_attempt_by_id(self, attempt_id: int) -> AssessmentAttempt | None:
        stmt = (
            select(AssessmentAttemptModel)
            .options(selectinload(AssessmentAttemptModel.answers))
            .where(AssessmentAttemptModel.id == attempt_id)
        )
        model = self._session.scalars(stmt).first()
        return self._to_attempt_entity(model) if model else None

    def update_attempt(self, attempt: AssessmentAttempt) -> AssessmentAttempt:
        if attempt.id is None:
            raise AssessmentAttemptNotFoundError("Assessment attempt ID is required for update.")
        stmt = (
            select(AssessmentAttemptModel)
            .options(selectinload(AssessmentAttemptModel.answers))
            .where(AssessmentAttemptModel.id == attempt.id)
        )
        model = self._session.scalars(stmt).first()
        if model is None:
            raise AssessmentAttemptNotFoundError(
                f"Assessment attempt with ID {attempt.id} was not found."
            )

        model.score = attempt.score
        model.total_questions = attempt.total_questions
        model.percentage = attempt.percentage
        model.passed = attempt.passed
        model.status = attempt.status
        model.submitted_at = attempt.submitted_at
        model.answers.clear()
        for ans in attempt.answers:
            model.answers.append(
                AttemptAnswerModel(
                    question_id=ans.question_id,
                    selected_option_index=ans.selected_option_index,
                    is_correct=ans.is_correct,
                )
            )
        self._session.commit()
        self._session.refresh(model)
        return self._to_attempt_entity(model)

    def list_attempts_by_assessment(
        self, assessment_id: int, user_id: int
    ) -> list[AssessmentAttempt]:
        stmt = (
            select(AssessmentAttemptModel)
            .options(selectinload(AssessmentAttemptModel.answers))
            .where(
                AssessmentAttemptModel.assessment_id == assessment_id,
                AssessmentAttemptModel.user_id == user_id,
            )
            .order_by(
                AssessmentAttemptModel.created_at.desc(),
                AssessmentAttemptModel.id.desc(),
            )
        )
        models = self._session.scalars(stmt).all()
        return [self._to_attempt_entity(m) for m in models]

    def list_attempts_by_assessments(
        self, assessment_ids: list[int], user_id: int
    ) -> list[AssessmentAttempt]:
        unique_ids = list(dict.fromkeys(assessment_ids))
        if not unique_ids:
            return []
        stmt = (
            select(AssessmentAttemptModel)
            .options(selectinload(AssessmentAttemptModel.answers))
            .where(
                AssessmentAttemptModel.assessment_id.in_(unique_ids),
                AssessmentAttemptModel.user_id == user_id,
            )
            .order_by(
                AssessmentAttemptModel.created_at.desc(),
                AssessmentAttemptModel.id.desc(),
            )
        )
        models = self._session.scalars(stmt).all()
        return [self._to_attempt_entity(m) for m in models]
