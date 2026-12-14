"""Pydantic response schemas for user-scoped in-app notifications.

Internal scheduling cycle keys (``due_cycle_at``) are intentionally omitted so
hidden due-date schedules are never leaked to API clients.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

from masar.domain.models.notification import Notification


class NotificationResponseSchema(BaseModel):
    """Serialized in-app notification returned to the owning user."""

    model_config = ConfigDict(extra="forbid")

    id: int
    notification_type: str
    title: str
    message: str
    schedule_id: int | None = None
    target_type: Literal["topic", "section"] | None = None
    target_id: int | None = None
    is_read: bool
    read_at: datetime | None = None
    created_at: datetime

    @classmethod
    def from_domain(cls, notification: Notification) -> "NotificationResponseSchema":
        """Map a domain Notification safely without internal schedule timestamps."""
        target_type: Literal["topic", "section"] | None = None
        if notification.target_type == "topic":
            target_type = "topic"
        elif notification.target_type == "section":
            target_type = "section"
        return cls(
            id=notification.id or 0,
            notification_type=notification.notification_type,
            title=notification.title,
            message=notification.message,
            schedule_id=notification.schedule_id,
            target_type=target_type,
            target_id=notification.target_id,
            is_read=notification.is_read,
            read_at=notification.read_at,
            created_at=notification.created_at,
        )


class UnreadCountResponseSchema(BaseModel):
    """Count of unread notifications for the authenticated user."""

    model_config = ConfigDict(extra="forbid")

    unread_count: int


class MarkAllNotificationsReadResponseSchema(BaseModel):
    """Number of notifications marked as read."""

    model_config = ConfigDict(extra="forbid")

    marked_count: int
