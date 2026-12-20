"""Section application service."""

from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.application.interfaces.repositories.journey_repository import (
    JourneyRepository,
)
from masar.application.interfaces.repositories.learning_objective_repository import (
    LearningObjectiveRepository,
)
from masar.application.interfaces.repositories.note_repository import NoteRepository
from masar.application.interfaces.repositories.project_requirement_repository import (
    ProjectRequirementRepository,
)
from masar.application.interfaces.repositories.revision_repository import (
    RevisionRepository,
)
from masar.application.interfaces.repositories.section_repository import (
    SectionRepository,
)
from masar.application.interfaces.repositories.topic_repository import TopicRepository
from masar.domain.exceptions import (
    AccessDeniedError,
    JourneyNotFoundError,
    SectionNotFoundError,
)
from masar.domain.models import Section


class SectionService:
    """Service handling sections within learning journeys."""

    def __init__(
        self,
        section_repository: SectionRepository,
        journey_repository: JourneyRepository | None = None,
        topic_repository: TopicRepository | None = None,
        note_repository: NoteRepository | None = None,
        revision_repository: RevisionRepository | None = None,
        learning_objective_repository: LearningObjectiveRepository | None = None,
        project_requirement_repository: ProjectRequirementRepository | None = None,
        assessment_repository: AssessmentRepository | None = None,
    ) -> None:
        self._section_repository = section_repository
        self._journey_repository = journey_repository
        self._topic_repository = topic_repository
        self._note_repository = note_repository
        self._revision_repository = revision_repository
        self._objective_repository = learning_objective_repository
        self._requirement_repository = project_requirement_repository
        self._assessment_repository = assessment_repository

    def _verify_journey_ownership(self, journey_id: int, user_id: int | None) -> None:
        if self._journey_repository:
            journey = self._journey_repository.get_by_id(journey_id)
            if not journey:
                raise JourneyNotFoundError(f"Journey with ID {journey_id} was not found.")
            if user_id is not None and journey.user_id is not None and journey.user_id != user_id:
                raise AccessDeniedError("You do not have permission to access sections in this journey.")

    def create_section(
        self,
        journey_id: int,
        title: str,
        user_id: int | None = None,
        *,
        order: int = 0,
        duration: str = "",
        why_it_matters: str = "",
        learning_objectives: list[str] | None = None,
        recommended_priorities: list[str] | None = None,
    ) -> Section:
        """Create a new section/phase inside a learning journey."""
        self._verify_journey_ownership(journey_id, user_id)
        section = Section(
            journey_id=journey_id,
            title=title,
            order=order,
            duration=duration,
            why_it_matters=why_it_matters,
            learning_objectives=learning_objectives if learning_objectives is not None else [],
            recommended_priorities=recommended_priorities if recommended_priorities is not None else [],
        )
        return self._section_repository.add(section)

    def list_sections(
        self,
        journey_id: int,
        user_id: int | None = None,
    ) -> list[Section]:
        """List all sections belonging to a specific journey."""
        self._verify_journey_ownership(journey_id, user_id)
        return self._section_repository.get_by_journey_id(journey_id)

    def get_section(
        self,
        section_id: int,
        user_id: int | None = None,
    ) -> Section:
        """Retrieve a section by its ID."""
        section = self._section_repository.get_by_id(section_id)
        if not section:
            raise SectionNotFoundError(f"Section with ID {section_id} was not found.")
        self._verify_journey_ownership(section.journey_id, user_id)
        return section

    def rename_section(
        self,
        section_id: int,
        title: str,
        user_id: int | None = None,
    ) -> Section:
        """Rename an existing section."""
        section = self.get_section(section_id, user_id=user_id)
        section.rename(title)
        return self._section_repository.update(section)

    def update_section(
        self,
        section_id: int,
        user_id: int | None = None,
        *,
        title: str | None = None,
        order: int | None = None,
        duration: str | None = None,
        why_it_matters: str | None = None,
        learning_objectives: list[str] | None = None,
        recommended_priorities: list[str] | None = None,
    ) -> Section:
        """Update an existing section's fields."""
        section = self.get_section(section_id, user_id=user_id)
        section.update(
            title=title,
            order=order,
            duration=duration,
            why_it_matters=why_it_matters,
            learning_objectives=learning_objectives,
            recommended_priorities=recommended_priorities,
        )
        return self._section_repository.update(section)

    def delete_section(
        self,
        section_id: int,
        user_id: int | None = None,
    ) -> None:
        """Delete a section and cascade delete its topics and notes."""
        section = self.get_section(section_id, user_id=user_id)
        owner_id = user_id
        if owner_id is None and self._journey_repository:
            journey = self._journey_repository.get_by_id(section.journey_id)
            owner_id = journey.user_id if journey else None

        topic_ids: list[int] = []
        if self._topic_repository:
            topics = self._topic_repository.get_by_section_id(section_id)
            topic_ids = [t.id for t in topics if t.id is not None]
            for tid in topic_ids:
                if self._note_repository:
                    self._note_repository.delete_by_topic_id(tid)
                if self._objective_repository:
                    self._objective_repository.delete_by_topic_id(tid)
                if self._requirement_repository:
                    self._requirement_repository.delete_by_topic_id(tid)
                if self._assessment_repository:
                    self._assessment_repository.delete_assessments_by_topic(tid)
            self._topic_repository.delete_by_section_id(section_id)

        if self._revision_repository and owner_id is not None:
            for tid in topic_ids:
                t_sched = self._revision_repository.get_schedule_for_target(owner_id, "topic", tid)
                if t_sched is not None and t_sched.id is not None:
                    self._revision_repository.delete_schedule(t_sched.id)
            s_sched = self._revision_repository.get_schedule_for_target(owner_id, "section", section_id)
            if s_sched is not None and s_sched.id is not None:
                self._revision_repository.delete_schedule(s_sched.id)

        deleted = self._section_repository.delete(section_id)
        if not deleted:
            raise SectionNotFoundError(f"Section with ID {section_id} was not found.")
