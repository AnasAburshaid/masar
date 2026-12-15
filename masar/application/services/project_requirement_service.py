"""Project requirement application service."""

from masar.application.interfaces.repositories import (
    JourneyRepository,
    ProjectRequirementRepository,
    SectionRepository,
    TopicRepository,
)
from masar.application.services._ownership import verify_topic_ownership
from masar.application.services.revision_service import RevisionService
from masar.domain.exceptions import ProjectRequirementNotFoundError, ValidationError
from masar.domain.models import ProjectRequirement, Topic


class ProjectRequirementService:
    """Service managing practical requirements and deliverables within project topics."""

    def __init__(
        self,
        requirement_repository: ProjectRequirementRepository,
        topic_repository: TopicRepository,
        section_repository: SectionRepository | None = None,
        journey_repository: JourneyRepository | None = None,
        revision_service: RevisionService | None = None,
    ) -> None:
        self._requirement_repo = requirement_repository
        self._topic_repo = topic_repository
        self._section_repo = section_repository
        self._journey_repo = journey_repository
        self._revision_service = revision_service

    def _verify_project(self, topic_id: int, user_id: int | None) -> Topic:
        topic = verify_topic_ownership(
            topic_id,
            user_id,
            topic_repository=self._topic_repo,
            section_repository=self._section_repo,
            journey_repository=self._journey_repo,
            error_message="You do not have permission to access requirements for this project.",
        )
        if not topic.is_project:
            raise ValidationError(
                "Project requirements can only be attached to learning items with item_type 'project'."
            )
        return topic

    def _sync_parent_project_completion(self, topic: Topic, user_id: int | None) -> None:
        if topic.id is None:
            return
        requirements = self._requirement_repo.get_by_topic_id(topic.id)
        if not requirements:
            return
        all_completed = all(item.is_completed for item in requirements)
        if topic.is_completed != all_completed:
            topic.set_status(all_completed)
            updated = self._topic_repo.update(topic)
            if self._revision_service is not None and updated.id is not None:
                self._revision_service.sync_topic_completion(updated.id, user_id, all_completed)

    def create_requirement(
        self,
        topic_id: int,
        description: str,
        user_id: int | None = None,
        *,
        requirement_type: str = "requirement",
        order: int = 0,
    ) -> ProjectRequirement:
        """Add a requirement or deliverable to a project item."""
        topic = self._verify_project(topic_id, user_id)
        requirement = ProjectRequirement(
            topic_id=topic_id,
            description=description,
            requirement_type=requirement_type,
            order=order,
        )
        saved = self._requirement_repo.add(requirement)
        self._sync_parent_project_completion(topic, user_id)
        return saved

    def list_requirements(
        self,
        topic_id: int,
        user_id: int | None = None,
    ) -> list[ProjectRequirement]:
        """List all requirements and deliverables belonging to a project in order."""
        self._verify_project(topic_id, user_id)
        return self._requirement_repo.get_by_topic_id(topic_id)

    def get_requirement(
        self,
        requirement_id: int,
        user_id: int | None = None,
    ) -> ProjectRequirement:
        """Retrieve a specific project requirement with ownership verification."""
        requirement = self._requirement_repo.get_by_id(requirement_id)
        if requirement is None:
            raise ProjectRequirementNotFoundError(
                f"Project requirement with ID {requirement_id} was not found."
            )
        self._verify_project(requirement.topic_id, user_id)
        return requirement

    def update_requirement(
        self,
        requirement_id: int,
        user_id: int | None = None,
        *,
        description: str | None = None,
        requirement_type: str | None = None,
        order: int | None = None,
        is_completed: bool | None = None,
    ) -> ProjectRequirement:
        """Update fields or completion status on a project requirement."""
        requirement = self.get_requirement(requirement_id, user_id=user_id)
        requirement.update(
            description=description,
            requirement_type=requirement_type,
            order=order,
            is_completed=is_completed,
        )
        updated = self._requirement_repo.update(requirement)
        if is_completed is not None:
            topic = self._verify_project(updated.topic_id, user_id)
            self._sync_parent_project_completion(topic, user_id)
        return updated

    def set_completion(
        self,
        requirement_id: int,
        completed: bool,
        user_id: int | None = None,
    ) -> ProjectRequirement:
        """Explicitly set completion status on a project requirement."""
        return self.update_requirement(requirement_id, user_id=user_id, is_completed=completed)

    def toggle_completion(
        self,
        requirement_id: int,
        user_id: int | None = None,
    ) -> ProjectRequirement:
        """Toggle completion status on a project requirement."""
        requirement = self.get_requirement(requirement_id, user_id=user_id)
        requirement.toggle_completion()
        updated = self._requirement_repo.update(requirement)
        topic = self._verify_project(updated.topic_id, user_id)
        self._sync_parent_project_completion(topic, user_id)
        return updated

    def delete_requirement(
        self,
        requirement_id: int,
        user_id: int | None = None,
    ) -> None:
        """Delete a project requirement and resync parent completion if requirements remain."""
        requirement = self.get_requirement(requirement_id, user_id=user_id)
        deleted = self._requirement_repo.delete(requirement_id)
        if not deleted:
            raise ProjectRequirementNotFoundError(
                f"Project requirement with ID {requirement_id} was not found."
            )
        topic = self._verify_project(requirement.topic_id, user_id)
        self._sync_parent_project_completion(topic, user_id)
