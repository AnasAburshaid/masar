"""In-memory repository implementation for in-app notifications."""

from dataclasses import replace
from datetime import datetime, timezone

from masar.application.interfaces.repositories.notification_repository import (
    NotificationRepository,
)
from masar.domain.exceptions.notification import (
    DuplicateNotificationError,
    NotificationNotFoundError,
)
from masar.domain.models.notification import Notification


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


class InMemoryNotificationRepository(NotificationRepository):
    """In-memory storage adapter for user-scoped in-app notifications."""

    def __init__(self) -> None:
        self._items: dict[int, Notification] = {}
        self._next_id = 1

    def exists_for_due_cycle(
        self, user_id: int, schedule_id: int, due_cycle_at: datetime
    ) -> bool:
        target_cycle = _utc(due_cycle_at)
        return any(
            n.user_id == user_id
            and n.schedule_id == schedule_id
            and n.due_cycle_at is not None
            and _utc(n.due_cycle_at) == target_cycle
            for n in self._items.values()
        )

    def add(self, notification: Notification) -> Notification:
        if (
            notification.schedule_id is not None
            and notification.due_cycle_at is not None
            and self.exists_for_due_cycle(
                notification.user_id,
                notification.schedule_id,
                notification.due_cycle_at,
            )
        ):
            raise DuplicateNotificationError(
                "A notification for this due revision cycle already exists."
            )
        stored = replace(notification)
        if stored.id is None:
            stored.id = self._next_id
        self._next_id = max(self._next_id, stored.id + 1)
        self._items[stored.id] = stored
        return replace(stored)

    def get_by_id(self, notification_id: int) -> Notification | None:
        item = self._items.get(notification_id)
        return replace(item) if item else None

    def list_by_user(
        self, user_id: int, *, unread_only: bool = False
    ) -> list[Notification]:
        items = [
            replace(n)
            for n in self._items.values()
            if n.user_id == user_id and (not unread_only or not n.is_read)
        ]
        items.sort(key=lambda n: (n.created_at, n.id or 0), reverse=True)
        return items

    def count_unread(self, user_id: int) -> int:
        return sum(
            1 for n in self._items.values() if n.user_id == user_id and not n.is_read
        )

    def update(self, notification: Notification) -> Notification:
        if notification.id is None or notification.id not in self._items:
            raise NotificationNotFoundError(
                f"Notification with ID {notification.id} was not found."
            )
        stored = replace(notification)
        self._items[stored.id or 0] = stored
        return replace(stored)

    def mark_all_read(self, user_id: int, read_at: datetime) -> int:
        count = 0
        aware_read = _utc(read_at)
        for item in self._items.values():
            if item.user_id == user_id and not item.is_read:
                item.mark_read(read_at=aware_read)
                count += 1
        return count

    def mark_schedule_notifications_read(
        self, user_id: int, schedule_id: int, read_at: datetime
    ) -> int:
        count = 0
        aware_read = _utc(read_at)
        for item in self._items.values():
            if item.user_id == user_id and item.schedule_id == schedule_id and not item.is_read:
                item.mark_read(read_at=aware_read)
                count += 1
        return count
