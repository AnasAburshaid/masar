"""Learning objective application service."""

from masar.application.interfaces.repositories import (
    JourneyRepository,
    LearningObjectiveRepository,
    SectionRepository,
    TopicRepository,
)
from masar.application.services._ownership import verify_topic_ownership
from masar.application.services.revision_service import RevisionService
from masar.domain.exceptions import LearningObjectiveNotFoundError
from masar.domain.models import LearningObjective, Topic


class LearningObjectiveService:
    """Service managing learning objectives within modules and topics."""

    def __init__(
        self,
        objective_repository: LearningObjectiveRepository,
        topic_repository: TopicRepository,
        section_repository: SectionRepository | None = None,
        journey_repository: JourneyRepository | None = None,
        revision_service: RevisionService | None = None,
    ) -> None:
        self._objective_repo = objective_repository
        self._topic_repo = topic_repository
        self._section_repo = section_repository
        self._journey_repo = journey_repository
        self._revision_service = revision_service

    def _verify_topic(self, topic_id: int, user_id: int | None) -> Topic:
        return verify_topic_ownership(
            topic_id,
            user_id,
            topic_repository=self._topic_repo,
            section_repository=self._section_repo,
            journey_repository=self._journey_repo,
            error_message="You do not have permission to access objectives for this topic.",
        )

    def _sync_parent_topic_completion(self, topic: Topic, user_id: int | None) -> None:
        if topic.id is None:
            return
        objectives = self._objective_repo.get_by_topic_id(topic.id)
        if not objectives:
            return
        all_completed = all(item.is_completed for item in objectives)
        if topic.is_completed != all_completed:
            topic.set_status(all_completed)
            updated = self._topic_repo.update(topic)
            if self._revision_service is not None and updated.id is not None:
                self._revision_service.sync_topic_completion(updated.id, user_id, all_completed)

    def create_objective(
        self,
        topic_id: int,
        description: str,
        user_id: int | None = None,
        *,
        order: int = 0,
    ) -> LearningObjective:
        """Add a learning objective to a topic/module."""
        topic = self._verify_topic(topic_id, user_id)
        objective = LearningObjective(
            topic_id=topic_id,
            description=description,
            order=order,
        )
        saved = self._objective_repo.add(objective)
        self._sync_parent_topic_completion(topic, user_id)
        return saved

    def list_objectives(
        self,
        topic_id: int,
        user_id: int | None = None,
    ) -> list[LearningObjective]:
        """List all learning objectives belonging to a topic in order."""
        self._verify_topic(topic_id, user_id)
        return self._objective_repo.get_by_topic_id(topic_id)

    def get_objective(
        self,
        objective_id: int,
        user_id: int | None = None,
    ) -> LearningObjective:
        """Retrieve a specific learning objective with ownership check."""
        objective = self._objective_repo.get_by_id(objective_id)
        if objective is None:
            raise LearningObjectiveNotFoundError(
                f"Learning objective with ID {objective_id} was not found."
            )
        self._verify_topic(objective.topic_id, user_id)
        return objective

    def update_objective(
        self,
        objective_id: int,
        user_id: int | None = None,
        *,
        description: str | None = None,
        order: int | None = None,
        is_completed: bool | None = None,
    ) -> LearningObjective:
        """Update fields or completion status on a learning objective."""
        objective = self.get_objective(objective_id, user_id=user_id)
        objective.update(description=description, order=order, is_completed=is_completed)
        updated = self._objective_repo.update(objective)
        if is_completed is not None:
            topic = self._verify_topic(updated.topic_id, user_id)
            self._sync_parent_topic_completion(topic, user_id)
        return updated

    def set_completion(
        self,
        objective_id: int,
        completed: bool,
        user_id: int | None = None,
    ) -> LearningObjective:
        """Explicitly set completion status on a learning objective."""
        return self.update_objective(objective_id, user_id=user_id, is_completed=completed)

    def toggle_completion(
        self,
        objective_id: int,
        user_id: int | None = None,
    ) -> LearningObjective:
        """Toggle completion status on a learning objective."""
        objective = self.get_objective(objective_id, user_id=user_id)
        objective.toggle_completion()
        updated = self._objective_repo.update(objective)
        topic = self._verify_topic(updated.topic_id, user_id)
        self._sync_parent_topic_completion(topic, user_id)
        return updated

    def delete_objective(
        self,
        objective_id: int,
        user_id: int | None = None,
    ) -> None:
        """Delete a learning objective and resync parent completion if children remain."""
        objective = self.get_objective(objective_id, user_id=user_id)
        deleted = self._objective_repo.delete(objective_id)
        if not deleted:
            raise LearningObjectiveNotFoundError(
                f"Learning objective with ID {objective_id} was not found."
            )
        topic = self._verify_topic(objective.topic_id, user_id)
        self._sync_parent_topic_completion(topic, user_id)
