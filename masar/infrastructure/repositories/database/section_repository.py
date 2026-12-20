"""SQLAlchemy database implementation of SectionRepository."""

import json
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from masar.application.interfaces.repositories.section_repository import (
    SectionRepository,
)
from masar.domain.exceptions import SectionNotFoundError
from masar.domain.models import Section
from masar.infrastructure.database.models import SectionModel


def _load_str_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(item) for item in parsed if isinstance(item, str)]
    except json.JSONDecodeError:
        pass
    return []


class SqlSectionRepository(SectionRepository):
    """PostgreSQL/SQLAlchemy implementation for Section persistence."""

    def __init__(self, session: Session) -> None:
        self._session = session

    @staticmethod
    def _to_entity(model: SectionModel) -> Section:
        return Section(
            id=model.id,
            journey_id=model.journey_id,
            title=model.title,
            order=model.order,
            duration=model.duration,
            why_it_matters=model.why_it_matters,
            learning_objectives=_load_str_list(model.learning_objectives_json),
            recommended_priorities=_load_str_list(model.recommended_priorities_json),
            created_at=model.created_at,
        )

    def add(self, section: Section) -> Section:
        model = SectionModel(
            journey_id=section.journey_id,
            title=section.title,
            order=section.order,
            duration=section.duration,
            why_it_matters=section.why_it_matters,
            learning_objectives_json=json.dumps(section.learning_objectives),
            recommended_priorities_json=json.dumps(section.recommended_priorities),
            created_at=section.created_at,
        )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def get_by_id(self, section_id: int) -> Section | None:
        model = self._session.get(SectionModel, section_id)
        return self._to_entity(model) if model else None

    def get_by_ids(self, section_ids: list[int]) -> list[Section]:
        unique_ids = list(dict.fromkeys(section_ids))
        if not unique_ids:
            return []
        stmt = (
            select(SectionModel)
            .where(SectionModel.id.in_(unique_ids))
            .order_by(SectionModel.order, SectionModel.id)
        )
        return [self._to_entity(m) for m in self._session.scalars(stmt).all()]

    def get_by_journey_id(self, journey_id: int) -> list[Section]:
        stmt = (
            select(SectionModel)
            .where(SectionModel.journey_id == journey_id)
            .order_by(SectionModel.order, SectionModel.id)
        )
        models = self._session.scalars(stmt).all()
        return [self._to_entity(m) for m in models]

    def get_by_journey_ids(self, journey_ids: list[int]) -> list[Section]:
        unique_ids = list(dict.fromkeys(journey_ids))
        if not unique_ids:
            return []
        stmt = (
            select(SectionModel)
            .where(SectionModel.journey_id.in_(unique_ids))
            .order_by(SectionModel.journey_id, SectionModel.order, SectionModel.id)
        )
        return [self._to_entity(m) for m in self._session.scalars(stmt).all()]

    def update(self, section: Section) -> Section:
        if section.id is None:
            raise ValueError("Cannot update section without an ID")
        model = self._session.get(SectionModel, section.id)
        if not model:
            raise SectionNotFoundError(f"Section with ID {section.id} was not found.")
        model.title = section.title
        model.order = section.order
        model.duration = section.duration
        model.why_it_matters = section.why_it_matters
        model.learning_objectives_json = json.dumps(section.learning_objectives)
        model.recommended_priorities_json = json.dumps(section.recommended_priorities)
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def delete(self, section_id: int) -> bool:
        model = self._session.get(SectionModel, section_id)
        if not model:
            return False
        self._session.delete(model)
        self._session.commit()
        return True

    def delete_by_journey_id(self, journey_id: int) -> int:
        stmt = delete(SectionModel).where(SectionModel.journey_id == journey_id)
        result = self._session.execute(stmt)
        self._session.commit()
        return int(result.rowcount)  # type: ignore[attr-defined]
