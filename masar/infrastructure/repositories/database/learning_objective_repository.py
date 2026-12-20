"""SQLAlchemy database implementation of LearningObjectiveRepository."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from masar.application.interfaces.repositories.learning_objective_repository import (
    LearningObjectiveRepository,
)
from masar.domain.exceptions import LearningObjectiveNotFoundError
from masar.domain.models import LearningObjective
from masar.infrastructure.database.models import LearningObjectiveModel


class SqlLearningObjectiveRepository(LearningObjectiveRepository):
    """PostgreSQL/SQLAlchemy implementation for LearningObjective persistence."""

    def __init__(self, session: Session) -> None:
        self._session = session

    @staticmethod
    def _to_entity(model: LearningObjectiveModel) -> LearningObjective:
        return LearningObjective(
            id=model.id,
            topic_id=model.topic_id,
            description=model.description,
            is_completed=model.is_completed,
            order=model.order,
            created_at=model.created_at,
        )

    def add(self, objective: LearningObjective) -> LearningObjective:
        model = LearningObjectiveModel(
            topic_id=objective.topic_id,
            description=objective.description,
            is_completed=objective.is_completed,
            order=objective.order,
            created_at=objective.created_at,
        )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def get_by_id(self, objective_id: int) -> LearningObjective | None:
        model = self._session.get(LearningObjectiveModel, objective_id)
        return self._to_entity(model) if model else None

    def get_by_topic_id(self, topic_id: int) -> list[LearningObjective]:
        stmt = (
            select(LearningObjectiveModel)
            .where(LearningObjectiveModel.topic_id == topic_id)
            .order_by(LearningObjectiveModel.order, LearningObjectiveModel.id)
        )
        models = self._session.scalars(stmt).all()
        return [self._to_entity(m) for m in models]

    def get_by_topic_ids(self, topic_ids: list[int]) -> list[LearningObjective]:
        unique_ids = list(dict.fromkeys(topic_ids))
        if not unique_ids:
            return []
        stmt = (
            select(LearningObjectiveModel)
            .where(LearningObjectiveModel.topic_id.in_(unique_ids))
            .order_by(
                LearningObjectiveModel.topic_id,
                LearningObjectiveModel.order,
                LearningObjectiveModel.id,
            )
        )
        return [self._to_entity(m) for m in self._session.scalars(stmt).all()]

    def update(self, objective: LearningObjective) -> LearningObjective:
        if objective.id is None:
            raise ValueError("Cannot update learning objective without an ID")
        model = self._session.get(LearningObjectiveModel, objective.id)
        if not model:
            raise LearningObjectiveNotFoundError(
                f"Learning objective with ID {objective.id} was not found."
            )
        model.description = objective.description
        model.is_completed = objective.is_completed
        model.order = objective.order
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def delete(self, objective_id: int) -> bool:
        model = self._session.get(LearningObjectiveModel, objective_id)
        if not model:
            return False
        self._session.delete(model)
        self._session.commit()
        return True

    def delete_by_topic_id(self, topic_id: int) -> int:
        stmt = delete(LearningObjectiveModel).where(LearningObjectiveModel.topic_id == topic_id)
        result = self._session.execute(stmt)
        self._session.commit()
        return int(result.rowcount)  # type: ignore[attr-defined]
