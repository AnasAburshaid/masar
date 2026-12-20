"""Topic repository abstraction."""

from abc import ABC, abstractmethod

from masar.domain.models import Topic


class TopicRepository(ABC):
    """Abstract repository interface for Topics."""

    @abstractmethod
    def add(self, topic: Topic) -> Topic:
        """Add a new topic to storage."""

    @abstractmethod
    def get_by_id(self, topic_id: int) -> Topic | None:
        """Retrieve a topic by ID."""

    @abstractmethod
    def get_by_section_id(self, section_id: int) -> list[Topic]:
        """Retrieve all topics belonging to a section."""

    def get_by_ids(self, topic_ids: list[int]) -> list[Topic]:
        """Batch-retrieve topics by IDs (overridden by adapters)."""
        out: list[Topic] = []
        for tid in dict.fromkeys(topic_ids):
            item = self.get_by_id(tid)
            if item is not None:
                out.append(item)
        return out

    def get_by_section_ids(self, section_ids: list[int]) -> list[Topic]:
        """Batch-retrieve topics for multiple sections (overridden by adapters)."""
        out: list[Topic] = []
        for sid in dict.fromkeys(section_ids):
            out.extend(self.get_by_section_id(sid))
        return out

    @abstractmethod
    def update(self, topic: Topic) -> Topic:
        """Update an existing topic."""

    @abstractmethod
    def delete(self, topic_id: int) -> bool:
        """Delete a topic by ID."""

    @abstractmethod
    def delete_by_section_id(self, section_id: int) -> int:
        """Delete all topics belonging to a section."""
