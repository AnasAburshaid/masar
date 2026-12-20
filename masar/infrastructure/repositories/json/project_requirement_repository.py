"""JSON project requirement repository implementation."""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from masar.application.interfaces.repositories.project_requirement_repository import (
    ProjectRequirementRepository,
)
from masar.domain.exceptions import ProjectRequirementNotFoundError
from masar.domain.models import ProjectRequirement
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


class JsonProjectRequirementRepository(ProjectRequirementRepository):
    """JSON file persistence implementation for project requirements."""

    _COLLECTION = "project_requirements"

    def __init__(self, storage: JsonStorage | str | Path | None = None) -> None:
        if isinstance(storage, JsonStorage):
            self._storage = storage
        elif storage is not None:
            self._storage = JsonStorage(storage)
        else:
            self._storage = JsonStorage("masar_data.json")

    @staticmethod
    def _to_entity(item: dict[str, Any]) -> ProjectRequirement:
        return ProjectRequirement(
            id=item["id"],
            topic_id=item["topic_id"],
            description=str(item["description"]),
            requirement_type=str(item.get("requirement_type") or "requirement"),
            is_completed=bool(item.get("is_completed", False)),
            order=int(item.get("order", 0)),
            created_at=_parse_dt(item.get("created_at")),
        )

    @staticmethod
    def _to_dict(requirement: ProjectRequirement) -> dict[str, Any]:
        return {
            "id": requirement.id,
            "topic_id": requirement.topic_id,
            "description": requirement.description,
            "requirement_type": requirement.requirement_type,
            "is_completed": requirement.is_completed,
            "order": requirement.order,
            "created_at": requirement.created_at.isoformat(),
        }

    def add(self, requirement: ProjectRequirement) -> ProjectRequirement:
        data = self._storage.load()
        items = data[self._COLLECTION]
        if requirement.id is None:
            max_id = max((entry["id"] for entry in items if "id" in entry), default=0)
            requirement.id = max_id + 1
        items.append(self._to_dict(requirement))
        self._storage.save(data)
        return requirement

    def get_by_id(self, requirement_id: int) -> ProjectRequirement | None:
        matches = self._storage.filter_collection(
            self._COLLECTION, lambda entry: entry.get("id") == requirement_id
        )
        return self._to_entity(matches[0]) if matches else None

    def get_by_topic_id(self, topic_id: int) -> list[ProjectRequirement]:
        matches = self._storage.filter_collection(
            self._COLLECTION, lambda entry: entry.get("topic_id") == topic_id
        )
        requirements = [self._to_entity(entry) for entry in matches]
        requirements.sort(key=lambda item: (item.order, item.id or 0))
        return requirements

    def get_by_topic_ids(self, topic_ids: list[int]) -> list[ProjectRequirement]:
        target = set(topic_ids)
        if not target:
            return []
        matches = self._storage.filter_collection(
            self._COLLECTION, lambda entry: entry.get("topic_id") in target
        )
        requirements = [self._to_entity(entry) for entry in matches]
        requirements.sort(key=lambda item: (item.topic_id, item.order, item.id or 0))
        return requirements

    def update(self, requirement: ProjectRequirement) -> ProjectRequirement:
        if requirement.id is None:
            raise ProjectRequirementNotFoundError(
                f"Project requirement with ID {requirement.id} was not found."
            )
        data = self._storage.load()
        for idx, entry in enumerate(data[self._COLLECTION]):
            if entry.get("id") == requirement.id:
                data[self._COLLECTION][idx] = self._to_dict(requirement)
                self._storage.save(data)
                return requirement
        raise ProjectRequirementNotFoundError(
            f"Project requirement with ID {requirement.id} was not found."
        )

    def delete(self, requirement_id: int) -> bool:
        data = self._storage.load()
        original = len(data[self._COLLECTION])
        data[self._COLLECTION] = [
            entry for entry in data[self._COLLECTION] if entry.get("id") != requirement_id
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
