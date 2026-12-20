"""Project requirement repository abstraction."""

from abc import ABC, abstractmethod

from masar.domain.models import ProjectRequirement


class ProjectRequirementRepository(ABC):
    """Abstract repository interface for ProjectRequirements."""

    @abstractmethod
    def add(self, requirement: ProjectRequirement) -> ProjectRequirement:
        """Add a new project requirement or deliverable to storage."""

    @abstractmethod
    def get_by_id(self, requirement_id: int) -> ProjectRequirement | None:
        """Retrieve a project requirement by ID."""

    @abstractmethod
    def get_by_topic_id(self, topic_id: int) -> list[ProjectRequirement]:
        """Retrieve all requirements and deliverables belonging to a project in order."""

    def get_by_topic_ids(self, topic_ids: list[int]) -> list[ProjectRequirement]:
        """Batch-retrieve project requirements for multiple projects (overridden by adapters)."""
        out: list[ProjectRequirement] = []
        for tid in dict.fromkeys(topic_ids):
            out.extend(self.get_by_topic_id(tid))
        return out

    @abstractmethod
    def update(self, requirement: ProjectRequirement) -> ProjectRequirement:
        """Update an existing project requirement."""

    @abstractmethod
    def delete(self, requirement_id: int) -> bool:
        """Delete a project requirement by ID."""

    @abstractmethod
    def delete_by_topic_id(self, topic_id: int) -> int:
        """Delete all requirements belonging to a project topic."""
