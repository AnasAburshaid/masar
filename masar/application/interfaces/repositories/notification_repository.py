"""In-app notification repository abstraction."""

from abc import ABC, abstractmethod
from datetime import datetime

from masar.domain.models.notification import Notification


class NotificationRepository(ABC):
    """Abstract repository for user-scoped in-app notifications."""

    @abstractmethod
    def add(self, notification: Notification) -> Notification:
        """Persist a new notification; raise DuplicateNotificationError if due cycle already notified."""

    @abstractmethod
    def get_by_id(self, notification_id: int) -> Notification | None:
        """Retrieve a notification by unique identifier."""

    @abstractmethod
    def exists_for_due_cycle(
        self, user_id: int, schedule_id: int, due_cycle_at: datetime
    ) -> bool:
        """Return True if a notification already exists for this user, schedule, and due timestamp."""

    def list_existing_due_keys(
        self, schedule_ids: list[int]
    ) -> set[tuple[int, int, datetime]]:
        """Batch-fetch existing (user_id, schedule_id, due_cycle_at) notification keys."""
        return set()

    def add_many(self, notifications: list[Notification]) -> list[Notification]:
        """Batch-insert notifications (overridden by adapters for single transaction)."""
        created: list[Notification] = []
        for item in notifications:
            created.append(self.add(item))
        return created

    @abstractmethod
    def list_by_user(
        self, user_id: int, *, unread_only: bool = False
    ) -> list[Notification]:
        """List notifications belonging to a user, newest first."""

    @abstractmethod
    def count_unread(self, user_id: int) -> int:
        """Return the number of unread notifications for a user."""

    @abstractmethod
    def update(self, notification: Notification) -> Notification:
        """Persist read/state updates to an existing notification."""

    @abstractmethod
    def mark_all_read(self, user_id: int, read_at: datetime) -> int:
        """Mark all unread notifications for ``user_id`` as read and return affected count."""

    @abstractmethod
    def mark_schedule_notifications_read(
        self, user_id: int, schedule_id: int, read_at: datetime
    ) -> int:
        """Mark unread due notifications for ``schedule_id`` as read when reviewed."""
