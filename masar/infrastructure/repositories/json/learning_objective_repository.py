"""JSON learning objective repository implementation."""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from masar.application.interfaces.repositories.learning_objective_repository import (
    LearningObjectiveRepository,
)
from masar.domain.exceptions import LearningObjectiveNotFoundError
from masar.domain.models import LearningObjective
from masar.infrastructure.storage.json_storage import JsonStorage


def _parse_dt(raw: Any) -> datetime:
    if isinstance(raw, datetime):
        return raw
    if isinstance(raw, str):
        try:
            return datetime.fromisoformat(raw)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


class JsonLearningObjectiveRepository(LearningObjectiveRepository):
    """JSON file persistence implementation for learning objectives."""

    _COLLECTION = "learning_objectives"

    def __init__(self, storage: JsonStorage | str | Path | None = None) -> None:
        if isinstance(storage, JsonStorage):
            self._storage = storage
        elif storage is not None:
            self._storage = JsonStorage(storage)
        else:
            self._storage = JsonStorage("masar_data.json")

    @staticmethod
    def _to_entity(item: dict[str, Any]) -> LearningObjective:
        return LearningObjective(
            id=item["id"],
            topic_id=item["topic_id"],
            description=str(item["description"]),
            is_completed=bool(item.get("is_completed", False)),
            order=int(item.get("order", 0)),
            created_at=_parse_dt(item.get("created_at")),
        )

    @staticmethod
    def _to_dict(objective: LearningObjective) -> dict[str, Any]:
        return {
            "id": objective.id,
            "topic_id": objective.topic_id,
            "description": objective.description,
            "is_completed": objective.is_completed,
            "order": objective.order,
            "created_at": objective.created_at.isoformat(),
        }

    def add(self, objective: LearningObjective) -> LearningObjective:
        data = self._storage.load()
        items = data[self._COLLECTION]
        if objective.id is None:
            max_id = max((entry["id"] for entry in items if "id" in entry), default=0)
            objective.id = max_id + 1
        items.append(self._to_dict(objective))
        self._storage.save(data)
        return objective

    def get_by_id(self, objective_id: int) -> LearningObjective | None:
        matches = self._storage.filter_collection(
            self._COLLECTION, lambda entry: entry.get("id") == objective_id
        )
        return self._to_entity(matches[0]) if matches else None

    def get_by_topic_id(self, topic_id: int) -> list[LearningObjective]:
        matches = self._storage.filter_collection(
            self._COLLECTION, lambda entry: entry.get("topic_id") == topic_id
        )
        objectives = [self._to_entity(entry) for entry in matches]
        objectives.sort(key=lambda item: (item.order, item.id or 0))
        return objectives

    def get_by_topic_ids(self, topic_ids: list[int]) -> list[LearningObjective]:
        target = set(topic_ids)
        if not target:
            return []
        matches = self._storage.filter_collection(
            self._COLLECTION, lambda entry: entry.get("topic_id") in target
        )
        objectives = [self._to_entity(entry) for entry in matches]
        objectives.sort(key=lambda item: (item.topic_id, item.order, item.id or 0))
        return objectives

    def update(self, objective: LearningObjective) -> LearningObjective:
        if objective.id is None:
            raise LearningObjectiveNotFoundError(
                f"Learning objective with ID {objective.id} was not found."
            )
        data = self._storage.load()
        for idx, entry in enumerate(data[self._COLLECTION]):
            if entry.get("id") == objective.id:
                data[self._COLLECTION][idx] = self._to_dict(objective)
                self._storage.save(data)
                return objective
        raise LearningObjectiveNotFoundError(
            f"Learning objective with ID {objective.id} was not found."
        )

    def delete(self, objective_id: int) -> bool:
        data = self._storage.load()
        original = len(data[self._COLLECTION])
        data[self._COLLECTION] = [
            entry for entry in data[self._COLLECTION] if entry.get("id") != objective_id
        ]
        if len(data[self._COLLECTION]) == original:
            return False
        self._storage.save(data)
        return True

    def delete_by_topic_id(self, topic_id: int) -> int:
        data = self._storage.load()
        original = len(data[self._COLLECTION])
        data[self._COLLECTION] = [
            entry for entry in data[self._COLLECTION] if entry.get("topic_id") != topic_id
        ]
        removed = original - len(data[self._COLLECTION])
        if removed > 0:
            self._storage.save(data)
        return removed
