"""SQLAlchemy database implementation of JourneyRepository."""

import json
from sqlalchemy import select
from sqlalchemy.orm import Session

from masar.application.interfaces.repositories.journey_repository import (
    JourneyRepository,
)
from masar.domain.exceptions import JourneyNotFoundError
from masar.domain.models import Journey
from masar.infrastructure.database.models import JourneyModel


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


class SqlJourneyRepository(JourneyRepository):
    """PostgreSQL/SQLAlchemy implementation for Journey persistence."""

    def __init__(self, session: Session) -> None:
        self._session = session

    @staticmethod
    def _to_entity(model: JourneyModel) -> Journey:
        return Journey(
            id=model.id,
            user_id=model.user_id,
            title=model.title,
            description=model.description,
            goals=_load_str_list(model.goals_json),
            expected_outcomes=_load_str_list(model.expected_outcomes_json),
            estimated_duration=model.estimated_duration,
            weekly_study_schedule=model.weekly_study_schedule,
            target_skills=_load_str_list(model.target_skills_json),
            created_at=model.created_at,
        )

    def add(self, entity: Journey) -> Journey:
        model = JourneyModel(
            user_id=entity.user_id,
            title=entity.title,
            description=entity.description,
            goals_json=json.dumps(entity.goals),
            expected_outcomes_json=json.dumps(entity.expected_outcomes),
            estimated_duration=entity.estimated_duration,
            weekly_study_schedule=entity.weekly_study_schedule,
            target_skills_json=json.dumps(entity.target_skills),
            created_at=entity.created_at,
        )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def get_by_id(self, entity_id: int) -> Journey | None:
        model = self._session.get(JourneyModel, entity_id)
        return self._to_entity(model) if model else None

    def get_by_ids(self, journey_ids: list[int]) -> list[Journey]:
        unique_ids = list(dict.fromkeys(journey_ids))
        if not unique_ids:
            return []
        stmt = select(JourneyModel).where(JourneyModel.id.in_(unique_ids)).order_by(JourneyModel.id)
        return [self._to_entity(m) for m in self._session.scalars(stmt).all()]

    def get_all(self) -> list[Journey]:
        stmt = select(JourneyModel).order_by(JourneyModel.id)
        models = self._session.scalars(stmt).all()
        return [self._to_entity(m) for m in models]

    def get_by_user_id(self, user_id: int) -> list[Journey]:
        stmt = select(JourneyModel).where(JourneyModel.user_id == user_id).order_by(JourneyModel.id)
        models = self._session.scalars(stmt).all()
        return [self._to_entity(m) for m in models]

    def update(self, entity: Journey) -> Journey:
        if entity.id is None:
            raise ValueError("Cannot update entity without an ID")
        model = self._session.get(JourneyModel, entity.id)
        if not model:
            raise JourneyNotFoundError(f"Journey with ID {entity.id} was not found.")
        model.title = entity.title
        model.description = entity.description
        model.goals_json = json.dumps(entity.goals)
        model.expected_outcomes_json = json.dumps(entity.expected_outcomes)
        model.estimated_duration = entity.estimated_duration
        model.weekly_study_schedule = entity.weekly_study_schedule
        model.target_skills_json = json.dumps(entity.target_skills)
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def delete(self, entity_id: int) -> bool:
        model = self._session.get(JourneyModel, entity_id)
        if not model:
            return False
        self._session.delete(model)
        self._session.commit()
        return True
