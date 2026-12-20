"""Journey application service."""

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
from masar.domain.exceptions import AccessDeniedError, JourneyNotFoundError
from masar.domain.models import Journey


class JourneyService:
    """Service handling learning journey use cases."""

    def __init__(
        self,
        repository: JourneyRepository,
        section_repository: SectionRepository | None = None,
        topic_repository: TopicRepository | None = None,
        note_repository: NoteRepository | None = None,
        revision_repository: RevisionRepository | None = None,
        learning_objective_repository: LearningObjectiveRepository | None = None,
        project_requirement_repository: ProjectRequirementRepository | None = None,
        assessment_repository: AssessmentRepository | None = None,
    ) -> None:
        self._repository = repository
        self._section_repository = section_repository
        self._topic_repository = topic_repository
        self._note_repository = note_repository
        self._revision_repository = revision_repository
        self._objective_repository = learning_objective_repository
        self._requirement_repository = project_requirement_repository
        self._assessment_repository = assessment_repository

    def create_journey(
        self,
        title: str,
        description: str = "",
        user_id: int | None = None,
        *,
        goals: list[str] | None = None,
        expected_outcomes: list[str] | None = None,
        estimated_duration: str = "",
        weekly_study_schedule: str = "",
        target_skills: list[str] | None = None,
    ) -> Journey:
        """Create a new learning journey."""
        journey = Journey(
            title=title,
            description=description,
            user_id=user_id,
            goals=goals if goals is not None else [],
            expected_outcomes=expected_outcomes if expected_outcomes is not None else [],
            estimated_duration=estimated_duration,
            weekly_study_schedule=weekly_study_schedule,
            target_skills=target_skills if target_skills is not None else [],
        )
        return self._repository.add(journey)

    def list_journeys(self, user_id: int | None = None) -> list[Journey]:
        """Return learning journeys, filtered by user_id if provided."""
        if user_id is not None:
            return self._repository.get_by_user_id(user_id)
        return self._repository.get_all()

    def get_journey(self, journey_id: int, user_id: int | None = None) -> Journey:
        """Retrieve a specific journey by ID, ensuring ownership matches if user_id is provided."""
        journey = self._repository.get_by_id(journey_id)
        if not journey:
            raise JourneyNotFoundError(f"Journey with ID {journey_id} was not found.")
        if user_id is not None and journey.user_id is not None and journey.user_id != user_id:
            raise AccessDeniedError("You do not have permission to access this journey.")
        return journey

    def update_journey(
        self,
        journey_id: int,
        title: str,
        description: str = "",
        user_id: int | None = None,
        *,
        goals: list[str] | None = None,
        expected_outcomes: list[str] | None = None,
        estimated_duration: str | None = None,
        weekly_study_schedule: str | None = None,
        target_skills: list[str] | None = None,
    ) -> Journey:
        """Update an existing learning journey's metadata."""
        journey = self.get_journey(journey_id, user_id=user_id)
        journey.update(
            title=title,
            description=description,
            goals=goals,
            expected_outcomes=expected_outcomes,
            estimated_duration=estimated_duration,
            weekly_study_schedule=weekly_study_schedule,
            target_skills=target_skills,
        )
        return self._repository.update(journey)

    def delete_journey(self, journey_id: int, user_id: int | None = None) -> None:
        """Delete a journey by ID and cascade delete associated sections/topics/notes."""
        journey = self.get_journey(journey_id, user_id=user_id)
        owner_id = user_id if user_id is not None else journey.user_id

        # Cascade delete revision schedules if repository is attached
        if self._revision_repository and owner_id is not None:
            for sched in self._revision_repository.list_schedules_by_journey(journey_id, owner_id):
                if sched.id is not None:
                    self._revision_repository.delete_schedule(sched.id)

        # Cascade delete sections, topics, and notes if repositories are attached
        if self._section_repository:
            sections = self._section_repository.get_by_journey_id(journey_id)
            for section in sections:
                if self._topic_repository and section.id is not None:
                    topics = self._topic_repository.get_by_section_id(section.id)
                    for topic in topics:
                        if topic.id is not None:
                            if self._note_repository:
                                self._note_repository.delete_by_topic_id(topic.id)
                            if self._objective_repository:
                                self._objective_repository.delete_by_topic_id(topic.id)
                            if self._requirement_repository:
                                self._requirement_repository.delete_by_topic_id(topic.id)
                            if self._assessment_repository:
                                self._assessment_repository.delete_assessments_by_topic(topic.id)
                    self._topic_repository.delete_by_section_id(section.id)
                if section.id is not None:
                    self._section_repository.delete(section.id)

        deleted = self._repository.delete(journey_id)
        if not deleted:
            raise JourneyNotFoundError(f"Journey with ID {journey_id} was not found.")
