"""In-memory learning objective repository implementation."""

from masar.application.interfaces.repositories.learning_objective_repository import (
    LearningObjectiveRepository,
)
from masar.domain.exceptions import LearningObjectiveNotFoundError
from masar.domain.models import LearningObjective


class InMemoryLearningObjectiveRepository(LearningObjectiveRepository):
    """In-memory storage implementation for learning objectives."""

    def __init__(self) -> None:
        self._objectives: dict[int, LearningObjective] = {}
        self._next_id: int = 1

    def add(self, objective: LearningObjective) -> LearningObjective:
        if objective.id is None:
            objective.id = self._next_id
            self._next_id += 1
        self._objectives[objective.id] = objective
        return objective

    def get_by_id(self, objective_id: int) -> LearningObjective | None:
        return self._objectives.get(objective_id)

    def get_by_topic_id(self, topic_id: int) -> list[LearningObjective]:
        items = [obj for obj in self._objectives.values() if obj.topic_id == topic_id]
        items.sort(key=lambda item: (item.order, item.id or 0))
        return items

    def update(self, objective: LearningObjective) -> LearningObjective:
        if objective.id is None or objective.id not in self._objectives:
            raise LearningObjectiveNotFoundError(
                f"Learning objective with ID {objective.id} was not found."
            )
        self._objectives[objective.id] = objective
        return objective

    def delete(self, objective_id: int) -> bool:
        if objective_id in self._objectives:
            del self._objectives[objective_id]
            return True
        return False

    def delete_by_topic_id(self, topic_id: int) -> int:
        to_delete = [
            obj_id for obj_id, obj in self._objectives.items() if obj.topic_id == topic_id
        ]
        for obj_id in to_delete:
            del self._objectives[obj_id]
        return len(to_delete)
