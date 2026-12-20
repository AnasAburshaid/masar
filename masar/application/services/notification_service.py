"""Application service for in-app notifications and automated due-revision scanning."""

from datetime import datetime, timezone

from masar.application.interfaces.repositories.journey_repository import JourneyRepository
from masar.application.interfaces.repositories.notification_repository import (
    NotificationRepository,
)
from masar.application.interfaces.repositories.revision_repository import RevisionRepository
from masar.application.interfaces.repositories.section_repository import SectionRepository
from masar.application.interfaces.repositories.topic_repository import TopicRepository
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.exceptions.notification import (
    DuplicateNotificationError,
    NotificationNotFoundError,
)
from masar.domain.models.notification import Notification
from masar.domain.models.revision import TARGET_TYPE_TOPIC, RevisionSchedule


class NotificationService:
    """Generates due-revision notifications cleanly without duplicates and manages read state."""

    def __init__(
        self,
        notification_repository: NotificationRepository,
        revision_repository: RevisionRepository,
        topic_repository: TopicRepository,
        section_repository: SectionRepository,
        journey_repository: JourneyRepository,
    ) -> None:
        self._notification_repo = notification_repository
        self._revision_repo = revision_repository
        self._topic_repo = topic_repository
        self._section_repo = section_repository
        self._journey_repo = journey_repository

    @staticmethod
    def _validate_positive_id(value: int, label: str) -> None:
        if isinstance(value, bool) or value <= 0:
            raise InvalidIdError(f"{label} must be a positive integer.")

    def _build_notification_copy(self, schedule: RevisionSchedule) -> tuple[str, str]:
        journey = self._journey_repo.get_by_id(schedule.journey_id)
        journey_suffix = f" in {journey.title}" if journey else ""

        if schedule.target_type == TARGET_TYPE_TOPIC:
            topic = self._topic_repo.get_by_id(schedule.target_id)
            label = topic.title if topic else f"Topic #{schedule.target_id}"
            title = f"Revision due: {label}"
            message = f"Your topic '{label}'{journey_suffix} is ready for spaced-repetition review."
        else:
            section = self._section_repo.get_by_id(schedule.target_id)
            label = section.title if section else f"Section #{schedule.target_id}"
            title = f"Section revision due: {label}"
            message = f"Your section '{label}'{journey_suffix} is ready for spaced-repetition review."

        return title[: Notification.MAX_TITLE_LENGTH], message[: Notification.MAX_MESSAGE_LENGTH]

    def scan_due_revisions_and_notify(
        self, *, as_of: datetime | None = None
    ) -> list[Notification]:
        """Detect due revision schedules across users and create deduplicated notifications."""
        reference = as_of or datetime.now(timezone.utc)
        due_schedules = self._revision_repo.list_all_due_schedules(as_of=reference)
        schedule_ids = [s.id for s in due_schedules if s.id is not None]
        if not schedule_ids:
            return []

        existing_keys = self._notification_repo.list_existing_due_keys(schedule_ids)
        pending_schedules = [
            s
            for s in due_schedules
            if s.id is not None
            and (
                s.user_id,
                s.id,
                s.next_review_at
                if s.next_review_at.tzinfo is not None
                else s.next_review_at.replace(tzinfo=timezone.utc),
            )
            not in existing_keys
        ]
        if not pending_schedules:
            return []

        journey_map = {
            j.id: j
            for j in self._journey_repo.get_by_ids([s.journey_id for s in pending_schedules])
            if j.id is not None
        }
        topic_ids = [
            s.target_id for s in pending_schedules if s.target_type == TARGET_TYPE_TOPIC
        ]
        section_ids = [
            s.target_id for s in pending_schedules if s.target_type != TARGET_TYPE_TOPIC
        ]
        topic_map = (
            {t.id: t for t in self._topic_repo.get_by_ids(topic_ids) if t.id is not None}
            if topic_ids
            else {}
        )
        section_map = (
            {
                sec.id: sec
                for sec in self._section_repo.get_by_ids(section_ids)
                if sec.id is not None
            }
            if section_ids
            else {}
        )

        to_create: list[Notification] = []
        for schedule in pending_schedules:
            journey = journey_map.get(schedule.journey_id)
            journey_suffix = f" in {journey.title}" if journey else ""
            if schedule.target_type == TARGET_TYPE_TOPIC:
                topic = topic_map.get(schedule.target_id)
                label = topic.title if topic else f"Topic #{schedule.target_id}"
                title = f"Revision due: {label}"
                message = (
                    f"Your topic '{label}'{journey_suffix} is ready for spaced-repetition review."
                )
            else:
                sec = section_map.get(schedule.target_id)
                label = sec.title if sec else f"Section #{schedule.target_id}"
                title = f"Section revision due: {label}"
                message = (
                    f"Your section '{label}'{journey_suffix} is ready for spaced-repetition review."
                )

            to_create.append(
                Notification(
                    user_id=schedule.user_id,
                    notification_type="revision_due",
                    title=title[: Notification.MAX_TITLE_LENGTH],
                    message=message[: Notification.MAX_MESSAGE_LENGTH],
                    schedule_id=schedule.id,
                    target_type=schedule.target_type,
                    target_id=schedule.target_id,
                    due_cycle_at=schedule.next_review_at,
                    created_at=reference,
                )
            )

        try:
            return self._notification_repo.add_many(to_create)
        except DuplicateNotificationError:
            created: list[Notification] = []
            for notif in to_create:
                try:
                    created.append(self._notification_repo.add(notif))
                except DuplicateNotificationError:
                    continue
            return created

    def list_notifications(
        self, user_id: int, *, unread_only: bool = False
    ) -> list[Notification]:
        """List notifications belonging to the authenticated user."""
        self._validate_positive_id(user_id, "User ID")
        return self._notification_repo.list_by_user(user_id, unread_only=unread_only)

    def get_unread_count(self, user_id: int) -> int:
        """Return count of unread notifications for a user."""
        self._validate_positive_id(user_id, "User ID")
        return self._notification_repo.count_unread(user_id)

    def mark_as_read(
        self,
        notification_id: int,
        user_id: int,
        *,
        read_at: datetime | None = None,
    ) -> Notification:
        """Mark one notification as read after verifying ownership."""
        self._validate_positive_id(notification_id, "Notification ID")
        self._validate_positive_id(user_id, "User ID")
        notification = self._notification_repo.get_by_id(notification_id)
        if notification is None:
            raise NotificationNotFoundError(
                f"Notification with ID {notification_id} was not found."
            )
        notification.verify_ownership(user_id)
        if notification.is_read:
            return notification
        notification.mark_read(read_at=read_at)
        return self._notification_repo.update(notification)

    def mark_all_as_read(
        self, user_id: int, *, read_at: datetime | None = None
    ) -> int:
        """Mark all unread notifications for the user as read."""
        self._validate_positive_id(user_id, "User ID")
        return self._notification_repo.mark_all_read(
            user_id, read_at or datetime.now(timezone.utc)
        )

    def mark_schedule_due_notifications_read(
        self,
        user_id: int,
        schedule_id: int,
        *,
        read_at: datetime | None = None,
    ) -> int:
        """Mark unread due notifications for a reviewed schedule as read."""
        self._validate_positive_id(user_id, "User ID")
        self._validate_positive_id(schedule_id, "Revision schedule ID")
        return self._notification_repo.mark_schedule_notifications_read(
            user_id, schedule_id, read_at or datetime.now(timezone.utc)
        )
