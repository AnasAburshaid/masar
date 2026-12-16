"""JSON profile repository implementation."""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from masar.application.interfaces.repositories.profile_repository import (
    ProfileRepository,
)
from masar.domain.models.profile import LearningProfile, ProfileActivity, ProfileItem
from masar.infrastructure.storage.json_storage import JsonStorage


class JsonProfileRepository(ProfileRepository):
    """JSON file persistence storage implementation for LearningProfile items."""

    def __init__(self, storage: JsonStorage | str | Path | None = None) -> None:
        if isinstance(storage, JsonStorage):
            self._storage = storage
        elif storage is not None:
            self._storage = JsonStorage(storage)
        else:
            self._storage = JsonStorage("masar_data.json")

    def _to_entity(self, item: dict[str, Any]) -> ProfileItem:
        created_at = item.get("created_at")
        if isinstance(created_at, str):
            try:
                created_dt = datetime.fromisoformat(created_at)
            except ValueError:
                created_dt = datetime.now(timezone.utc)
        else:
            created_dt = datetime.now(timezone.utc)

        updated_at = item.get("updated_at")
        if isinstance(updated_at, str):
            try:
                updated_dt = datetime.fromisoformat(updated_at)
            except ValueError:
                updated_dt = None
        else:
            updated_dt = None

        raw_tools = item.get("tools_used")
        tools_used = [str(t) for t in raw_tools] if isinstance(raw_tools, list) else []
        raw_highlights = item.get("highlights")
        highlights = [str(h) for h in raw_highlights] if isinstance(raw_highlights, list) else []

        return ProfileItem(
            id=item["id"],
            user_id=item["user_id"],
            category=item["category"],
            name=item["name"],
            level=item.get("level"),
            description=item.get("description"),
            duration=item.get("duration"),
            tools_used=tools_used,
            organization=item.get("organization"),
            role=item.get("role"),
            start_date=item.get("start_date"),
            end_date=item.get("end_date"),
            is_current=bool(item.get("is_current", False)),
            highlights=highlights,
            status=item.get("status"),
            is_confirmed=item.get("is_confirmed", False),
            source_type=item.get("source_type", "manual"),
            source_id=item.get("source_id"),
            created_at=created_dt,
            updated_at=updated_dt,
        )

    def _to_dict(self, item: ProfileItem) -> dict[str, Any]:
        return {
            "id": item.id,
            "user_id": item.user_id,
            "category": item.category,
            "name": item.name,
            "level": item.level,
            "description": item.description,
            "duration": item.duration,
            "tools_used": item.tools_used,
            "organization": item.organization,
            "role": item.role,
            "start_date": item.start_date,
            "end_date": item.end_date,
            "is_current": item.is_current,
            "highlights": item.highlights,
            "status": item.status,
            "is_confirmed": item.is_confirmed,
            "source_type": item.source_type,
            "source_id": item.source_id,
            "created_at": item.created_at.isoformat() if item.created_at else None,
            "updated_at": item.updated_at.isoformat() if item.updated_at else None,
        }

    def get_profile(self, user_id: int) -> LearningProfile:
        data = self._storage.load()
        items_data = data.get("profile_items", [])
        items = [self._to_entity(i) for i in items_data if i.get("user_id") == user_id]

        users_data = data.get("users", [])
        bio = ""
        for u in users_data:
            if u.get("id") == user_id:
                bio = u.get("bio", "")
                break

        return LearningProfile(user_id=user_id, bio=bio, items=items)

    def add_item(self, item: ProfileItem) -> ProfileItem:
        data = self._storage.load()
        items = data.get("profile_items", [])
        if item.id is None:
            max_id = max((i["id"] for i in items), default=0)
            item.id = max_id + 1
        items.append(self._to_dict(item))
        data["profile_items"] = items
        self._storage.save(data)
        return item

    def get_item(self, item_id: int) -> Optional[ProfileItem]:
        data = self._storage.load()
        items = data.get("profile_items", [])
        for item in items:
            if item.get("id") == item_id:
                return self._to_entity(item)
        return None

    def update_item(self, item: ProfileItem) -> ProfileItem:
        if item.id is None:
            raise ValueError("Cannot update a profile item without an ID.")
        data = self._storage.load()
        items = data.get("profile_items", [])
        for i, val in enumerate(items):
            if val.get("id") == item.id:
                items[i] = self._to_dict(item)
                data["profile_items"] = items
                self._storage.save(data)
                return item
        raise ValueError(f"Profile item {item.id} not found.")

    def delete_item(self, item_id: int) -> bool:
        data = self._storage.load()
        items = data.get("profile_items", [])
        filtered = [i for i in items if i.get("id") != item_id]
        if len(filtered) < len(items):
            data["profile_items"] = filtered
            self._storage.save(data)
            return True
        return False

    def update_bio(self, user_id: int, bio: str) -> None:
        data = self._storage.load()
        users = data.get("users", [])
        for u in users:
            if u.get("id") == user_id:
                u["bio"] = bio
                break
        data["users"] = users
        self._storage.save(data)

    @staticmethod
    def _activity_to_entity(raw: dict[str, Any]) -> ProfileActivity:
        created_at = raw.get("created_at")
        if isinstance(created_at, str):
            try:
                created_dt = datetime.fromisoformat(created_at)
            except ValueError:
                created_dt = datetime.now(timezone.utc)
        elif isinstance(created_at, datetime):
            created_dt = created_at
        else:
            created_dt = datetime.now(timezone.utc)

        return ProfileActivity(
            id=raw.get("id"),
            user_id=raw["user_id"],
            event_type=raw["event_type"],
            description=raw["description"],
            category=raw.get("category"),
            item_id=raw.get("item_id"),
            document_id=raw.get("document_id"),
            created_at=created_dt,
        )

    @staticmethod
    def _activity_to_dict(activity: ProfileActivity) -> dict[str, Any]:
        return {
            "id": activity.id,
            "user_id": activity.user_id,
            "event_type": activity.event_type,
            "description": activity.description,
            "category": activity.category,
            "item_id": activity.item_id,
            "document_id": activity.document_id,
            "created_at": activity.created_at.isoformat() if activity.created_at else None,
        }

    def record_activity(self, activity: ProfileActivity) -> ProfileActivity:
        data = self._storage.load()
        activities = data.get("profile_activities", [])
        if activity.id is None:
            max_id = max((a["id"] for a in activities), default=0)
            activity.id = max_id + 1
        activities.append(self._activity_to_dict(activity))
        # Keep recent bounded log per storage cleanly without dropping older recent entries
        data["profile_activities"] = activities
        self._storage.save(data)
        return activity

    def list_activities(self, user_id: int, limit: int = 50) -> list[ProfileActivity]:
        data = self._storage.load()
        raw_list = data.get("profile_activities", [])
        entries = [
            self._activity_to_entity(raw)
            for raw in raw_list
            if raw.get("user_id") == user_id
        ]
        ordered = sorted(entries, key=lambda a: (a.created_at, a.id or 0), reverse=True)
        return ordered[: max(1, limit)]
