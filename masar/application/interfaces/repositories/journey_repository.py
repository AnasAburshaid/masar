"""Journey repository abstraction."""

from abc import ABC, abstractmethod

from masar.domain.models import Journey


class JourneyRepository(ABC):
    """Abstract repository interface for Learning Journeys."""

    @abstractmethod
    def add(self, journey: Journey) -> Journey:
        """Add a new journey to storage."""

    @abstractmethod
    def get_by_id(self, journey_id: int) -> Journey | None:
        """Retrieve a journey by its unique identifier."""

    def get_by_ids(self, journey_ids: list[int]) -> list[Journey]:
        """Batch-retrieve journeys by IDs (overridden by adapters)."""
        out: list[Journey] = []
        for jid in dict.fromkeys(journey_ids):
            item = self.get_by_id(jid)
            if item is not None:
                out.append(item)
        return out

    @abstractmethod
    def get_all(self) -> list[Journey]:
        """Retrieve all journeys."""

    @abstractmethod
    def get_by_user_id(self, user_id: int) -> list[Journey]:
        """Retrieve all journeys belonging to a specific user."""

    @abstractmethod
    def update(self, journey: Journey) -> Journey:
        """Update an existing journey."""

    @abstractmethod
    def delete(self, journey_id: int) -> bool:
        """Delete a journey by ID. Returns True if deleted, False otherwise."""
