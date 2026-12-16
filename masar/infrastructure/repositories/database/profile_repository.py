"""SQLAlchemy implementation of ProfileRepository."""

import json
from typing import Optional
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from masar.application.interfaces.repositories.profile_repository import (
    ProfileRepository,
)
from masar.domain.models.profile import LearningProfile, ProfileActivity, ProfileItem
from masar.infrastructure.database.models import (
    ProfileActivityModel,
    ProfileItemModel,
    UserModel,
)


class SqlProfileRepository(ProfileRepository):
    """SQLAlchemy repository for learning knowledge profile items and bio."""

    def __init__(self, session: Session) -> None:
        self._session = session

    @staticmethod
    def _parse_tools_used(raw_json: str | None) -> list[str]:
        if not raw_json:
            return []
        try:
            loaded = json.loads(raw_json)
            if isinstance(loaded, list):
                return [str(t) for t in loaded if str(t).strip()]
        except json.JSONDecodeError:
            pass
        return []

    @classmethod
    def _to_entity(cls, model: ProfileItemModel) -> ProfileItem:
        return ProfileItem(
            id=model.id,
            user_id=model.user_id,
            category=model.category,
            name=model.name,
            level=model.level,
            description=model.description,
            duration=model.duration,
            tools_used=cls._parse_tools_used(model.tools_used_json),
            organization=model.organization,
            role=model.role,
            start_date=model.start_date,
            end_date=model.end_date,
            is_current=model.is_current,
            highlights=cls._parse_tools_used(model.highlights_json),
            status=model.status,
            is_confirmed=model.is_confirmed,
            source_type=model.source_type,
            source_id=model.source_id,
            created_at=model.created_at,
            updated_at=model.updated_at,
        )

    def get_profile(self, user_id: int) -> LearningProfile:
        user = self._session.get(UserModel, user_id)
        bio = user.bio if user and hasattr(user, "bio") else ""

        stmt = (
            select(ProfileItemModel)
            .where(ProfileItemModel.user_id == user_id)
            .order_by(ProfileItemModel.category, ProfileItemModel.name)
        )
        models = self._session.scalars(stmt).all()
        items = [self._to_entity(m) for m in models]
        return LearningProfile(user_id=user_id, bio=bio, items=items)

    def add_item(self, item: ProfileItem) -> ProfileItem:
        model = ProfileItemModel(
            user_id=item.user_id,
            category=item.category,
            name=item.name,
            level=item.level,
            description=item.description,
            duration=item.duration,
            tools_used_json=json.dumps(item.tools_used),
            organization=item.organization,
            role=item.role,
            start_date=item.start_date,
            end_date=item.end_date,
            is_current=item.is_current,
            highlights_json=json.dumps(item.highlights),
            status=item.status,
            is_confirmed=item.is_confirmed,
            source_type=item.source_type,
            source_id=item.source_id,
            created_at=item.created_at,
            updated_at=item.updated_at,
        )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def get_item(self, item_id: int) -> Optional[ProfileItem]:
        model = self._session.get(ProfileItemModel, item_id)
        return self._to_entity(model) if model else None

    def update_item(self, item: ProfileItem) -> ProfileItem:
        if item.id is None:
            raise ValueError("Cannot update a profile item without an ID.")
        model = self._session.get(ProfileItemModel, item.id)
        if model is None:
            raise ValueError(f"Profile item {item.id} not found.")
        model.category = item.category
        model.name = item.name
        model.level = item.level
        model.description = item.description
        model.duration = item.duration
        model.tools_used_json = json.dumps(item.tools_used)
        model.organization = item.organization
        model.role = item.role
        model.start_date = item.start_date
        model.end_date = item.end_date
        model.is_current = item.is_current
        model.highlights_json = json.dumps(item.highlights)
        model.status = item.status
        model.is_confirmed = item.is_confirmed
        model.source_type = item.source_type
        model.source_id = item.source_id
        model.updated_at = item.updated_at
        self._session.commit()
        self._session.refresh(model)
        return self._to_entity(model)

    def delete_item(self, item_id: int) -> bool:
        model = self._session.get(ProfileItemModel, item_id)
        if model is not None:
            self._session.delete(model)
            self._session.commit()
            return True
        return False

    def update_bio(self, user_id: int, bio: str) -> None:
        user = self._session.get(UserModel, user_id)
        if user is not None:
            user.bio = bio
            self._session.commit()

    @staticmethod
    def _activity_to_entity(model: ProfileActivityModel) -> ProfileActivity:
        return ProfileActivity(
            id=model.id,
            user_id=model.user_id,
            event_type=model.event_type,
            description=model.description,
            category=model.category,
            item_id=model.item_id,
            document_id=model.document_id,
            created_at=model.created_at,
        )

    def record_activity(self, activity: ProfileActivity) -> ProfileActivity:
        model = ProfileActivityModel(
            user_id=activity.user_id,
            event_type=activity.event_type,
            description=activity.description,
            category=activity.category,
            item_id=activity.item_id,
            document_id=activity.document_id,
            created_at=activity.created_at,
        )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._activity_to_entity(model)

    def list_activities(self, user_id: int, limit: int = 50) -> list[ProfileActivity]:
        stmt = (
            select(ProfileActivityModel)
            .where(ProfileActivityModel.user_id == user_id)
            .order_by(desc(ProfileActivityModel.created_at), desc(ProfileActivityModel.id))
            .limit(max(1, limit))
        )
        models = self._session.scalars(stmt).all()
        return [self._activity_to_entity(m) for m in models]
