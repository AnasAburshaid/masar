"""Section repository abstraction."""

from abc import ABC, abstractmethod

from masar.domain.models import Section


class SectionRepository(ABC):
    """Abstract repository interface for Sections."""

    @abstractmethod
    def add(self, section: Section) -> Section:
        """Add a new section to storage."""

    @abstractmethod
    def get_by_id(self, section_id: int) -> Section | None:
        """Retrieve a section by its ID."""

    @abstractmethod
    def get_by_journey_id(self, journey_id: int) -> list[Section]:
        """Retrieve all sections belonging to a journey."""

    def get_by_ids(self, section_ids: list[int]) -> list[Section]:
        """Batch-retrieve sections by IDs (overridden by adapters)."""
        out: list[Section] = []
        for sid in dict.fromkeys(section_ids):
            item = self.get_by_id(sid)
            if item is not None:
                out.append(item)
        return out

    def get_by_journey_ids(self, journey_ids: list[int]) -> list[Section]:
        """Batch-retrieve sections for multiple journeys (overridden by adapters)."""
        out: list[Section] = []
        for jid in dict.fromkeys(journey_ids):
            out.extend(self.get_by_journey_id(jid))
        return out

    @abstractmethod
    def update(self, section: Section) -> Section:
        """Update an existing section."""

    @abstractmethod
    def delete(self, section_id: int) -> bool:
        """Delete a section by ID."""

    @abstractmethod
    def delete_by_journey_id(self, journey_id: int) -> int:
        """Delete all sections belonging to a journey."""
