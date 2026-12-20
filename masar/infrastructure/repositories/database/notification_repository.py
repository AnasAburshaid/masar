"""SQLAlchemy repository implementation for in-app notifications."""

from datetime import datetime, timezone

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from masar.application.interfaces.repositories.notification_repository import (
    NotificationRepository,
)
from masar.domain.exceptions.notification import (
    DuplicateNotificationError,
    NotificationNotFoundError,
)
from masar.domain.models.notification import Notification
from masar.infrastructure.database.models import NotificationModel


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


class SqlNotificationRepository(NotificationRepository):
    """SQLAlchemy persistence adapter for user-scoped in-app notifications."""

    def __init__(self, session: Session) -> None:
        self._session = session

    @staticmethod
    def _to_entity(model: NotificationModel) -> Notification:
        return Notification(
            id=model.id,
            user_id=model.user_id,
            notification_type=model.notification_type,
            title=model.title,
            message=model.message,
            schedule_id=model.schedule_id,
            target_type=model.target_type,
            target_id=model.target_id,
            due_cycle_at=model.due_cycle_at,
            is_read=model.is_read,
            read_at=model.read_at,
            created_at=model.created_at,
        )

    def _refresh_snapshot(self) -> None:
        from masar.infrastructure.database.session import is_in_request_session_scope

        if is_in_request_session_scope():
            return
        if not (self._session.dirty or self._session.new or self._session.deleted):
            self._session.rollback()
            self._session.expire_all()

    def exists_for_due_cycle(
        self, user_id: int, schedule_id: int, due_cycle_at: datetime
    ) -> bool:
        self._refresh_snapshot()
        target_cycle = _utc(due_cycle_at)
        stmt = select(NotificationModel.due_cycle_at).where(
            NotificationModel.user_id == user_id,
            NotificationModel.schedule_id == schedule_id,
            NotificationModel.due_cycle_at.is_not(None),
        )
        return any(_utc(dt) == target_cycle for dt in self._session.scalars(stmt).all() if dt)

    def list_existing_due_keys(
        self, schedule_ids: list[int]
    ) -> set[tuple[int, int, datetime]]:
        unique_ids = list(dict.fromkeys(schedule_ids))
        if not unique_ids:
            return set()
        self._refresh_snapshot()
        stmt = select(
            NotificationModel.user_id,
            NotificationModel.schedule_id,
            NotificationModel.due_cycle_at,
        ).where(
            NotificationModel.schedule_id.in_(unique_ids),
            NotificationModel.due_cycle_at.is_not(None),
        )
        keys: set[tuple[int, int, datetime]] = set()
        for uid, sid, dt in self._session.execute(stmt).all():
            if sid is not None and dt is not None:
                keys.add((int(uid), int(sid), _utc(dt)))
        return keys

    def add_many(self, notifications: list[Notification]) -> list[Notification]:
        if not notifications:
            return []
        models = [
            NotificationModel(
                user_id=n.user_id,
                notification_type=n.notification_type,
                title=n.title,
                message=n.message,
                schedule_id=n.schedule_id,
                target_type=n.target_type,
                target_id=n.target_id,
                due_cycle_at=_utc(n.due_cycle_at) if n.due_cycle_at is not None else None,
                is_read=n.is_read,
                read_at=n.read_at,
                created_at=n.created_at,
            )
            for n in notifications
        ]
        self._session.add_all(models)
        try:
            self._session.flush()
            entities = [self._to_entity(m) for m in models]
            self._session.commit()
        except IntegrityError as err:
            self._session.rollback()
            raise DuplicateNotificationError(
                "A notification for this due revision cycle already exists."
            ) from err
        return entities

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

        model = NotificationModel(
            user_id=notification.user_id,
            notification_type=notification.notification_type,
            title=notification.title,
            message=notification.message,
            schedule_id=notification.schedule_id,
            target_type=notification.target_type,
            target_id=notification.target_id,
            due_cycle_at=_utc(notification.due_cycle_at)
            if notification.due_cycle_at is not None
            else None,
            is_read=notification.is_read,
            read_at=notification.read_at,
            created_at=notification.created_at,
        )
        self._session.add(model)
        try:
            self._session.commit()
        except IntegrityError as err:
            self._session.rollback()
            raise DuplicateNotificationError(
                "A notification for this due revision cycle already exists."
            ) from err
        self._session.refresh(model)
        return self._to_entity(model)

    def get_by_id(self, notification_id: int) -> Notification | None:
        self._refresh_snapshot()
        model = self._session.get(NotificationModel, notification_id)
        return self._to_entity(model) if model else None

    def list_by_user(
        self, user_id: int, *, unread_only: bool = False
    ) -> list[Notification]:
        self._refresh_snapshot()
        stmt = select(NotificationModel).where(NotificationModel.user_id == user_id)
        if unread_only:
            stmt = stmt.where(NotificationModel.is_read.is_(False))
        stmt = stmt.order_by(NotificationModel.created_at.desc(), NotificationModel.id.desc())
        return [self._to_entity(m) for m in self._session.scalars(stmt).all()]

    def count_unread(self, user_id: int) -> int:
        self._refresh_snapshot()
        stmt = select(func.count(NotificationModel.id)).where(
            NotificationModel.user_id == user_id,
            NotificationModel.is_read.is_(False),
        )
        return int(self._session.scalar(stmt) or 0)

    def update(self, notification: Notification) -> Notification:
        model = (
            self._session.get(NotificationModel, notification.id)
            if notification.id is not None
            else None
        )
        if model is None:
            raise NotificationNotFoundError(
                f"Notification with ID {notification.id} was not found."
            )
        model.is_read = notification.is_read
        model.read_at = notification.read_at
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def mark_all_read(self, user_id: int, read_at: datetime) -> int:
        aware_read = _utc(read_at)
        stmt = (
            update(NotificationModel)
            .where(
                NotificationModel.user_id == user_id,
                NotificationModel.is_read.is_(False),
            )
            .values(is_read=True, read_at=aware_read)
        )
        result = self._session.execute(stmt)
        self._session.commit()
        return int(result.rowcount or 0)  # type: ignore[attr-defined]

    def mark_schedule_notifications_read(
        self, user_id: int, schedule_id: int, read_at: datetime
    ) -> int:
        aware_read = _utc(read_at)
        stmt = (
            update(NotificationModel)
            .where(
                NotificationModel.user_id == user_id,
                NotificationModel.schedule_id == schedule_id,
                NotificationModel.is_read.is_(False),
            )
            .values(is_read=True, read_at=aware_read)
        )
        result = self._session.execute(stmt)
        self._session.commit()
        return int(result.rowcount or 0)  # type: ignore[attr-defined]
