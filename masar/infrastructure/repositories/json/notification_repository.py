"""JSON repository implementation for in-app notifications."""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from masar.application.interfaces.repositories.notification_repository import (
    NotificationRepository,
)
from masar.domain.exceptions.notification import (
    DuplicateNotificationError,
    NotificationNotFoundError,
)
from masar.domain.models.notification import Notification
from masar.infrastructure.storage.json_storage import JsonStorage

NOTIFICATIONS_KEY = "notifications"


def _dt(raw: Any) -> datetime:
    if isinstance(raw, str):
        try:
            parsed = datetime.fromisoformat(raw)
            return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


def _dt_or_none(raw: Any) -> datetime | None:
    return _dt(raw) if raw else None


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


class JsonNotificationRepository(NotificationRepository):
    """JSON file persistence adapter for in-app notifications."""

    def __init__(self, storage: JsonStorage | str | Path | None = None) -> None:
        if isinstance(storage, JsonStorage):
            self._storage = storage
        elif storage is not None:
            self._storage = JsonStorage(storage)
        else:
            self._storage = JsonStorage("masar_data.json")

    @staticmethod
    def _to_dict(n: Notification) -> dict[str, Any]:
        return {
            "id": n.id,
            "user_id": n.user_id,
            "notification_type": n.notification_type,
            "title": n.title,
            "message": n.message,
            "schedule_id": n.schedule_id,
            "target_type": n.target_type,
            "target_id": n.target_id,
            "due_cycle_at": _utc(n.due_cycle_at).isoformat() if n.due_cycle_at else None,
            "is_read": n.is_read,
            "read_at": _utc(n.read_at).isoformat() if n.read_at else None,
            "created_at": _utc(n.created_at).isoformat(),
        }

    @staticmethod
    def _from_dict(item: dict[str, Any]) -> Notification:
        schedule_id = item.get("schedule_id")
        target_id = item.get("target_id")
        return Notification(
            id=int(item["id"]),
            user_id=int(item["user_id"]),
            notification_type=str(item.get("notification_type", "revision_due")),
            title=str(item["title"]),
            message=str(item["message"]),
            schedule_id=int(schedule_id) if schedule_id is not None else None,
            target_type=str(item["target_type"]) if item.get("target_type") else None,
            target_id=int(target_id) if target_id is not None else None,
            due_cycle_at=_dt_or_none(item.get("due_cycle_at")),
            is_read=bool(item.get("is_read", False)),
            read_at=_dt_or_none(item.get("read_at")),
            created_at=_dt(item.get("created_at")),
        )

    @staticmethod
    def _matches_cycle(
        item: dict[str, Any], user_id: int, schedule_id: int, due_cycle_at: datetime
    ) -> bool:
        if item.get("user_id") != user_id or item.get("schedule_id") != schedule_id:
            return False
        raw_cycle = item.get("due_cycle_at")
        if not raw_cycle:
            return False
        return _dt(raw_cycle) == _utc(due_cycle_at)

    def exists_for_due_cycle(
        self, user_id: int, schedule_id: int, due_cycle_at: datetime
    ) -> bool:
        matches = self._storage.filter_collection(
            NOTIFICATIONS_KEY,
            lambda i: i.get("user_id") == user_id and i.get("schedule_id") == schedule_id,
        )
        return any(self._matches_cycle(i, user_id, schedule_id, due_cycle_at) for i in matches)

    def list_existing_due_keys(
        self, schedule_ids: list[int]
    ) -> set[tuple[int, int, datetime]]:
        target = set(schedule_ids)
        if not target:
            return set()
        matches = self._storage.filter_collection(
            NOTIFICATIONS_KEY,
            lambda i: i.get("schedule_id") in target and bool(i.get("due_cycle_at")),
        )
        keys: set[tuple[int, int, datetime]] = set()
        for item in matches:
            sid = item.get("schedule_id")
            raw_dt = item.get("due_cycle_at")
            if sid is not None and raw_dt:
                keys.add((int(item["user_id"]), int(sid), _dt(raw_dt)))
        return keys

    def add_many(self, notifications: list[Notification]) -> list[Notification]:
        if not notifications:
            return []
        data = self._storage.load()
        items = data.get(NOTIFICATIONS_KEY, [])
        next_id = max((int(i["id"]) for i in items), default=0) + 1
        created: list[Notification] = []
        for n in notifications:
            if (
                n.schedule_id is not None
                and n.due_cycle_at is not None
                and any(
                    self._matches_cycle(i, n.user_id, n.schedule_id, n.due_cycle_at)
                    for i in items
                )
            ):
                raise DuplicateNotificationError(
                    "A notification for this due revision cycle already exists."
                )
            if n.id is None:
                n.id = next_id
                next_id += 1
            items.append(self._to_dict(n))
            created.append(n)
        data[NOTIFICATIONS_KEY] = items
        self._storage.save(data)
        return created

    def add(self, notification: Notification) -> Notification:
        data = self._storage.load()
        items = data.get(NOTIFICATIONS_KEY, [])
        if (
            notification.schedule_id is not None
            and notification.due_cycle_at is not None
            and any(
                self._matches_cycle(
                    i,
                    notification.user_id,
                    notification.schedule_id,
                    notification.due_cycle_at,
                )
                for i in items
            )
        ):
            raise DuplicateNotificationError(
                "A notification for this due revision cycle already exists."
            )
        if notification.id is None:
            notification.id = max((int(i["id"]) for i in items), default=0) + 1
        items.append(self._to_dict(notification))
        data[NOTIFICATIONS_KEY] = items
        self._storage.save(data)
        return notification

    def get_by_id(self, notification_id: int) -> Notification | None:
        matches = self._storage.filter_collection(
            NOTIFICATIONS_KEY, lambda item: item.get("id") == notification_id
        )
        return self._from_dict(matches[0]) if matches else None

    def list_by_user(
        self, user_id: int, *, unread_only: bool = False
    ) -> list[Notification]:
        matches = self._storage.filter_collection(
            NOTIFICATIONS_KEY,
            lambda i: i.get("user_id") == user_id
            and (not unread_only or not i.get("is_read", False)),
        )
        items = [self._from_dict(i) for i in matches]
        items.sort(key=lambda n: (n.created_at, n.id or 0), reverse=True)
        return items

    def count_unread(self, user_id: int) -> int:
        matches = self._storage.filter_collection(
            NOTIFICATIONS_KEY,
            lambda i: i.get("user_id") == user_id and not i.get("is_read", False),
        )
        return len(matches)

    def update(self, notification: Notification) -> Notification:
        data = self._storage.load()
        items = data.get(NOTIFICATIONS_KEY, [])
        for idx, item in enumerate(items):
            if item.get("id") == notification.id:
                items[idx] = self._to_dict(notification)
                data[NOTIFICATIONS_KEY] = items
                self._storage.save(data)
                return notification
        raise NotificationNotFoundError(
            f"Notification with ID {notification.id} was not found."
        )

    def mark_all_read(self, user_id: int, read_at: datetime) -> int:
        data = self._storage.load()
        items = data.get(NOTIFICATIONS_KEY, [])
        count = 0
        iso_read = _utc(read_at).isoformat()
        for item in items:
            if item.get("user_id") == user_id and not item.get("is_read", False):
                item["is_read"] = True
                item["read_at"] = iso_read
                count += 1
        if count > 0:
            data[NOTIFICATIONS_KEY] = items
            self._storage.save(data)
        return count

    def mark_schedule_notifications_read(
        self, user_id: int, schedule_id: int, read_at: datetime
    ) -> int:
        data = self._storage.load()
        items = data.get(NOTIFICATIONS_KEY, [])
        count = 0
        iso_read = _utc(read_at).isoformat()
        for item in items:
            if (
                item.get("user_id") == user_id
                and item.get("schedule_id") == schedule_id
                and not item.get("is_read", False)
            ):
                item["is_read"] = True
                item["read_at"] = iso_read
                count += 1
        if count > 0:
            data[NOTIFICATIONS_KEY] = items
            self._storage.save(data)
        return count
