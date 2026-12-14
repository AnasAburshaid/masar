"""In-app notification endpoints for Masar REST API."""

from typing import Annotated
from fastapi import APIRouter, Depends, Path, Query, status

from masar.application.schemas.notification import (
    MarkAllNotificationsReadResponseSchema,
    NotificationResponseSchema,
    UnreadCountResponseSchema,
)
from masar.application.services import NotificationService
from masar.domain.models import User
from masar.presentation.api.dependencies import (
    get_current_user,
    get_notification_service,
)

router = APIRouter(tags=["Notifications"])


@router.get(
    "/notifications",
    response_model=list[NotificationResponseSchema],
    status_code=status.HTTP_200_OK,
    summary="List in-app notifications for the current user",
)
def list_notifications(
    notification_service: Annotated[NotificationService, Depends(get_notification_service)],
    current_user: Annotated[User, Depends(get_current_user)],
    unread_only: Annotated[
        bool, Query(description="Filter to unread notifications only")
    ] = False,
) -> list[NotificationResponseSchema]:
    """Retrieve in-app notifications owned by the authenticated user (newest first)."""
    items = notification_service.list_notifications(
        user_id=current_user.id or 1,
        unread_only=unread_only,
    )
    return [NotificationResponseSchema.from_domain(n) for n in items]


@router.get(
    "/notifications/unread-count",
    response_model=UnreadCountResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Count unread notifications for the current user",
)
def get_unread_notification_count(
    notification_service: Annotated[NotificationService, Depends(get_notification_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> UnreadCountResponseSchema:
    """Return unread notification count for navigation badges."""
    count = notification_service.get_unread_count(user_id=current_user.id or 1)
    return UnreadCountResponseSchema(unread_count=count)


@router.patch(
    "/notifications/{notification_id}/read",
    response_model=NotificationResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Mark a single notification as read",
)
@router.post(
    "/notifications/{notification_id}/read",
    response_model=NotificationResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Mark a single notification as read",
)
def mark_notification_read(
    notification_id: Annotated[int, Path(..., gt=0, description="Notification ID to mark read")],
    notification_service: Annotated[NotificationService, Depends(get_notification_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> NotificationResponseSchema:
    """Mark one notification belonging to the current user as read."""
    item = notification_service.mark_as_read(
        notification_id=notification_id,
        user_id=current_user.id or 1,
    )
    return NotificationResponseSchema.from_domain(item)


@router.post(
    "/notifications/read-all",
    response_model=MarkAllNotificationsReadResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Mark all notifications for the current user as read",
)
def mark_all_notifications_read(
    notification_service: Annotated[NotificationService, Depends(get_notification_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> MarkAllNotificationsReadResponseSchema:
    """Mark every unread notification owned by the current user as read."""
    marked = notification_service.mark_all_as_read(user_id=current_user.id or 1)
    return MarkAllNotificationsReadResponseSchema(marked_count=marked)
