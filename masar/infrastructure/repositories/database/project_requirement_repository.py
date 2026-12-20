"""SQLAlchemy database implementation of ProjectRequirementRepository."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from masar.application.interfaces.repositories.project_requirement_repository import (
    ProjectRequirementRepository,
)
from masar.domain.exceptions import ProjectRequirementNotFoundError
from masar.domain.models import ProjectRequirement
from masar.infrastructure.database.models import ProjectRequirementModel


class SqlProjectRequirementRepository(ProjectRequirementRepository):
    """PostgreSQL/SQLAlchemy implementation for ProjectRequirement persistence."""

    def __init__(self, session: Session) -> None:
        self._session = session

    @staticmethod
    def _to_entity(model: ProjectRequirementModel) -> ProjectRequirement:
        return ProjectRequirement(
            id=model.id,
            topic_id=model.topic_id,
            description=model.description,
            requirement_type=model.requirement_type,
            is_completed=model.is_completed,
            order=model.order,
            created_at=model.created_at,
        )

    def add(self, requirement: ProjectRequirement) -> ProjectRequirement:
        model = ProjectRequirementModel(
            topic_id=requirement.topic_id,
            description=requirement.description,
            requirement_type=requirement.requirement_type,
            is_completed=requirement.is_completed,
            order=requirement.order,
            created_at=requirement.created_at,
        )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def get_by_id(self, requirement_id: int) -> ProjectRequirement | None:
        model = self._session.get(ProjectRequirementModel, requirement_id)
        return self._to_entity(model) if model else None

    def get_by_topic_id(self, topic_id: int) -> list[ProjectRequirement]:
        stmt = (
            select(ProjectRequirementModel)
            .where(ProjectRequirementModel.topic_id == topic_id)
            .order_by(ProjectRequirementModel.order, ProjectRequirementModel.id)
        )
        models = self._session.scalars(stmt).all()
        return [self._to_entity(m) for m in models]

    def get_by_topic_ids(self, topic_ids: list[int]) -> list[ProjectRequirement]:
        unique_ids = list(dict.fromkeys(topic_ids))
        if not unique_ids:
            return []
        stmt = (
            select(ProjectRequirementModel)
            .where(ProjectRequirementModel.topic_id.in_(unique_ids))
            .order_by(
                ProjectRequirementModel.topic_id,
                ProjectRequirementModel.order,
                ProjectRequirementModel.id,
            )
        )
        return [self._to_entity(m) for m in self._session.scalars(stmt).all()]

    def update(self, requirement: ProjectRequirement) -> ProjectRequirement:
        if requirement.id is None:
            raise ValueError("Cannot update project requirement without an ID")
        model = self._session.get(ProjectRequirementModel, requirement.id)
        if not model:
            raise ProjectRequirementNotFoundError(
                f"Project requirement with ID {requirement.id} was not found."
            )
        model.description = requirement.description
        model.requirement_type = requirement.requirement_type
        model.is_completed = requirement.is_completed
        model.order = requirement.order
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def delete(self, requirement_id: int) -> bool:
        model = self._session.get(ProjectRequirementModel, requirement_id)
        if not model:
            return False
        self._session.delete(model)
        self._session.commit()
        return True

    def delete_by_topic_id(self, topic_id: int) -> int:
        stmt = delete(ProjectRequirementModel).where(
            ProjectRequirementModel.topic_id == topic_id
        )
        result = self._session.execute(stmt)
        self._session.commit()
        return int(result.rowcount)  # type: ignore[attr-defined]
