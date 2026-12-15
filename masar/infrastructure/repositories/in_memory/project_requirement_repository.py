"""In-memory project requirement repository implementation."""

from masar.application.interfaces.repositories.project_requirement_repository import (
    ProjectRequirementRepository,
)
from masar.domain.exceptions import ProjectRequirementNotFoundError
from masar.domain.models import ProjectRequirement


class InMemoryProjectRequirementRepository(ProjectRequirementRepository):
    """In-memory storage implementation for project requirements."""

    def __init__(self) -> None:
        self._requirements: dict[int, ProjectRequirement] = {}
        self._next_id: int = 1

    def add(self, requirement: ProjectRequirement) -> ProjectRequirement:
        if requirement.id is None:
            requirement.id = self._next_id
            self._next_id += 1
        self._requirements[requirement.id] = requirement
        return requirement

    def get_by_id(self, requirement_id: int) -> ProjectRequirement | None:
        return self._requirements.get(requirement_id)

    def get_by_topic_id(self, topic_id: int) -> list[ProjectRequirement]:
        items = [req for req in self._requirements.values() if req.topic_id == topic_id]
        items.sort(key=lambda item: (item.order, item.id or 0))
        return items

    def update(self, requirement: ProjectRequirement) -> ProjectRequirement:
        if requirement.id is None or requirement.id not in self._requirements:
            raise ProjectRequirementNotFoundError(
                f"Project requirement with ID {requirement.id} was not found."
            )
        self._requirements[requirement.id] = requirement
        return requirement

    def delete(self, requirement_id: int) -> bool:
        if requirement_id in self._requirements:
            del self._requirements[requirement_id]
            return True
        return False

    def delete_by_topic_id(self, topic_id: int) -> int:
        to_delete = [
            req_id for req_id, req in self._requirements.items() if req.topic_id == topic_id
        ]
        for req_id in to_delete:
            del self._requirements[req_id]
        return len(to_delete)
