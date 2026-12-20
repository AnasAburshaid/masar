"""SQLAlchemy database implementation of TopicRepository."""

import json
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from masar.application.interfaces.repositories.topic_repository import TopicRepository
from masar.domain.exceptions import TopicNotFoundError
from masar.domain.models import ProjectDetails, Topic
from masar.infrastructure.database.models import TopicModel


def _deserialize_project_details(raw: str | None) -> ProjectDetails | None:
    if not raw:
        return None
    try:
        data = json.loads(raw)
        if isinstance(data, dict):
            return ProjectDetails(
                description=str(data.get("description") or ""),
                objectives=[str(x) for x in data.get("objectives", []) if isinstance(x, str)],
                deliverables=[str(x) for x in data.get("deliverables", []) if isinstance(x, str)],
                technologies=[str(x) for x in data.get("technologies", []) if isinstance(x, str)],
            )
    except json.JSONDecodeError:
        pass
    return None


def _serialize_project_details(details: ProjectDetails | None) -> str | None:
    if details is None:
        return None
    return json.dumps(
        {
            "description": details.description,
            "objectives": details.objectives,
            "deliverables": details.deliverables,
            "technologies": details.technologies,
        }
    )


class SqlTopicRepository(TopicRepository):
    """PostgreSQL/SQLAlchemy implementation for Topic / Learning Item persistence."""

    def __init__(self, session: Session) -> None:
        self._session = session

    @staticmethod
    def _to_entity(model: TopicModel) -> Topic:
        return Topic(
            id=model.id,
            section_id=model.section_id,
            title=model.title,
            is_completed=model.is_completed,
            item_type=model.item_type,
            order=model.order,
            description=model.description,
            project_details=_deserialize_project_details(model.project_details_json),
            created_at=model.created_at,
        )

    def add(self, topic: Topic) -> Topic:
        model = TopicModel(
            section_id=topic.section_id,
            title=topic.title,
            is_completed=topic.is_completed,
            item_type=topic.item_type,
            order=topic.order,
            description=topic.description,
            project_details_json=_serialize_project_details(topic.project_details),
            created_at=topic.created_at,
        )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def get_by_id(self, topic_id: int) -> Topic | None:
        model = self._session.get(TopicModel, topic_id)
        return self._to_entity(model) if model else None

    def get_by_ids(self, topic_ids: list[int]) -> list[Topic]:
        unique_ids = list(dict.fromkeys(topic_ids))
        if not unique_ids:
            return []
        stmt = (
            select(TopicModel)
            .where(TopicModel.id.in_(unique_ids))
            .order_by(TopicModel.order, TopicModel.id)
        )
        return [self._to_entity(m) for m in self._session.scalars(stmt).all()]

    def get_by_section_id(self, section_id: int) -> list[Topic]:
        stmt = (
            select(TopicModel)
            .where(TopicModel.section_id == section_id)
            .order_by(TopicModel.order, TopicModel.id)
        )
        models = self._session.scalars(stmt).all()
        return [self._to_entity(m) for m in models]

    def get_by_section_ids(self, section_ids: list[int]) -> list[Topic]:
        unique_ids = list(dict.fromkeys(section_ids))
        if not unique_ids:
            return []
        stmt = (
            select(TopicModel)
            .where(TopicModel.section_id.in_(unique_ids))
            .order_by(TopicModel.section_id, TopicModel.order, TopicModel.id)
        )
        return [self._to_entity(m) for m in self._session.scalars(stmt).all()]

    def update(self, topic: Topic) -> Topic:
        if topic.id is None:
            raise ValueError("Cannot update topic without an ID")
        model = self._session.get(TopicModel, topic.id)
        if not model:
            raise TopicNotFoundError(f"Topic with ID {topic.id} was not found.")
        model.title = topic.title
        model.is_completed = topic.is_completed
        model.item_type = topic.item_type
        model.order = topic.order
        model.description = topic.description
        model.project_details_json = _serialize_project_details(topic.project_details)
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def delete(self, topic_id: int) -> bool:
        model = self._session.get(TopicModel, topic_id)
        if not model:
            return False
        self._session.delete(model)
        self._session.commit()
        return True

    def delete_by_section_id(self, section_id: int) -> int:
        stmt = delete(TopicModel).where(TopicModel.section_id == section_id)
        result = self._session.execute(stmt)
        self._session.commit()
        return int(result.rowcount)  # type: ignore[attr-defined]
