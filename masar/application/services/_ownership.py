"""Shared ancestor ownership verification helpers for topic-scoped services."""

from masar.application.interfaces.repositories import (
    JourneyRepository,
    SectionRepository,
    TopicRepository,
)
from masar.domain.exceptions import (
    AccessDeniedError,
    SectionNotFoundError,
    TopicNotFoundError,
)
from masar.domain.models import Topic


def verify_topic_ownership(
    topic_id: int,
    user_id: int | None,
    *,
    topic_repository: TopicRepository,
    section_repository: SectionRepository | None,
    journey_repository: JourneyRepository | None,
    error_message: str = "You do not have permission to access this learning item.",
) -> Topic:
    """Resolve a topic and verify parent section/journey ownership when user_id is provided."""
    topic = topic_repository.get_by_id(topic_id)
    if topic is None:
        raise TopicNotFoundError(f"Topic with ID {topic_id} was not found.")

    if user_id is not None and section_repository is not None and journey_repository is not None:
        section = section_repository.get_by_id(topic.section_id)
        if section is None:
            raise SectionNotFoundError(f"Section with ID {topic.section_id} was not found.")
        journey = journey_repository.get_by_id(section.journey_id)
        if journey is not None and journey.user_id is not None and journey.user_id != user_id:
            raise AccessDeniedError(error_message)

    return topic
