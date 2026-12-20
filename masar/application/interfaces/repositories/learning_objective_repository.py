"""Learning objective repository abstraction."""

from abc import ABC, abstractmethod

from masar.domain.models import LearningObjective


class LearningObjectiveRepository(ABC):
    """Abstract repository interface for LearningObjectives."""

    @abstractmethod
    def add(self, objective: LearningObjective) -> LearningObjective:
        """Add a new learning objective to storage."""

    @abstractmethod
    def get_by_id(self, objective_id: int) -> LearningObjective | None:
        """Retrieve a learning objective by ID."""

    @abstractmethod
    def get_by_topic_id(self, topic_id: int) -> list[LearningObjective]:
        """Retrieve all learning objectives belonging to a topic in learning order."""

    def get_by_topic_ids(self, topic_ids: list[int]) -> list[LearningObjective]:
        """Batch-retrieve learning objectives for multiple topics (overridden by adapters)."""
        out: list[LearningObjective] = []
        for tid in dict.fromkeys(topic_ids):
            out.extend(self.get_by_topic_id(tid))
        return out

    @abstractmethod
    def update(self, objective: LearningObjective) -> LearningObjective:
        """Update an existing learning objective."""

    @abstractmethod
    def delete(self, objective_id: int) -> bool:
        """Delete a learning objective by ID."""

    @abstractmethod
    def delete_by_topic_id(self, topic_id: int) -> int:
        """Delete all learning objectives belonging to a topic."""
