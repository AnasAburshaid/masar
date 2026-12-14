"""SQLAlchemy repository implementation for revision schedules, reviews, and flashcards."""

from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from masar.application.interfaces.repositories.revision_repository import RevisionRepository
from masar.domain.exceptions.revision import (
    DuplicateRevisionScheduleError,
    RevisionScheduleNotFoundError,
)
from masar.domain.models.revision import (
    TARGET_TYPE_TOPIC,
    Flashcard,
    ReviewRecord,
    RevisionSchedule,
)
from masar.infrastructure.database.models import (
    FlashcardModel,
    ReviewRecordModel,
    RevisionScheduleModel,
)


class SqlRevisionRepository(RevisionRepository):
    """SQLAlchemy persistence adapter for revision data."""

    def __init__(self, session: Session) -> None:
        self._session = session

    @staticmethod
    def _to_schedule(model: RevisionScheduleModel) -> RevisionSchedule:
        is_topic = model.topic_id is not None
        target_id = model.topic_id if model.topic_id is not None else model.section_id
        assert target_id is not None
        return RevisionSchedule(
            id=model.id,
            user_id=model.user_id,
            journey_id=model.journey_id,
            target_type="topic" if is_topic else "section",
            target_id=target_id,
            next_review_at=model.next_review_at,
            state=model.state,
            interval_days=model.interval_days,
            ease_factor=model.ease_factor,
            repetitions=model.repetitions,
            lapses=model.lapses,
            last_reviewed_at=model.last_reviewed_at,
            revision_assessment_id=model.revision_assessment_id,
            created_at=model.created_at,
            updated_at=model.updated_at,
        )

    @staticmethod
    def _apply_schedule(model: RevisionScheduleModel, s: RevisionSchedule) -> None:
        is_topic = s.target_type == TARGET_TYPE_TOPIC
        model.user_id = s.user_id
        model.journey_id = s.journey_id
        model.topic_id = s.target_id if is_topic else None
        model.section_id = None if is_topic else s.target_id
        model.next_review_at = s.next_review_at
        model.state = s.state
        model.interval_days = s.interval_days
        model.ease_factor = s.ease_factor
        model.repetitions = s.repetitions
        model.lapses = s.lapses
        model.last_reviewed_at = s.last_reviewed_at
        model.revision_assessment_id = s.revision_assessment_id

    @staticmethod
    def _to_record(model: ReviewRecordModel) -> ReviewRecord:
        return ReviewRecord(
            id=model.id,
            schedule_id=model.schedule_id,
            user_id=model.user_id,
            outcome=model.outcome,
            scheduled_for=model.scheduled_for,
            previous_state=model.previous_state,
            new_state=model.new_state,
            previous_interval_days=model.previous_interval_days,
            new_interval_days=model.new_interval_days,
            score_percentage=model.score_percentage,
            assessment_attempt_id=model.assessment_attempt_id,
            reviewed_at=model.reviewed_at,
        )

    @staticmethod
    def _to_flashcard(model: FlashcardModel) -> Flashcard:
        return Flashcard(
            id=model.id,
            schedule_id=model.schedule_id,
            user_id=model.user_id,
            topic_id=model.topic_id,
            front=model.front,
            back=model.back,
            created_at=model.created_at,
        )

    def _target_filter(self, user_id: int, target_type: str, target_id: int) -> list[object]:
        column = (
            RevisionScheduleModel.topic_id
            if target_type == TARGET_TYPE_TOPIC
            else RevisionScheduleModel.section_id
        )
        return [RevisionScheduleModel.user_id == user_id, column == target_id]

    def add_schedule(self, schedule: RevisionSchedule) -> RevisionSchedule:
        if self.get_schedule_for_target(
            schedule.user_id, schedule.target_type, schedule.target_id
        ):
            raise DuplicateRevisionScheduleError(
                "A revision schedule already exists for this target."
            )
        model = RevisionScheduleModel(
            created_at=schedule.created_at, updated_at=schedule.updated_at
        )
        self._apply_schedule(model, schedule)
        self._session.add(model)
        try:
            self._session.commit()
        except IntegrityError as err:
            self._session.rollback()
            raise DuplicateRevisionScheduleError(
                "A revision schedule already exists for this target."
            ) from err
        self._session.refresh(model)
        return self._to_schedule(model)

    def get_schedule_by_id(self, schedule_id: int) -> RevisionSchedule | None:
        model = self._session.get(RevisionScheduleModel, schedule_id)
        return self._to_schedule(model) if model else None

    def get_schedule_for_target(
        self, user_id: int, target_type: str, target_id: int
    ) -> RevisionSchedule | None:
        stmt = select(RevisionScheduleModel).where(
            *self._target_filter(user_id, target_type, target_id)  # type: ignore[arg-type]
        )
        model = self._session.scalars(stmt).first()
        return self._to_schedule(model) if model else None

    def list_schedules_by_user(self, user_id: int) -> list[RevisionSchedule]:
        stmt = (
            select(RevisionScheduleModel)
            .where(RevisionScheduleModel.user_id == user_id)
            .order_by(RevisionScheduleModel.next_review_at, RevisionScheduleModel.id)
        )
        return [self._to_schedule(m) for m in self._session.scalars(stmt).all()]

    def list_schedules_by_journey(
        self, journey_id: int, user_id: int
    ) -> list[RevisionSchedule]:
        stmt = (
            select(RevisionScheduleModel)
            .where(
                RevisionScheduleModel.user_id == user_id,
                RevisionScheduleModel.journey_id == journey_id,
            )
            .order_by(RevisionScheduleModel.next_review_at, RevisionScheduleModel.id)
        )
        return [self._to_schedule(m) for m in self._session.scalars(stmt).all()]

    def list_due_schedules(
        self, user_id: int, as_of: datetime | None = None
    ) -> list[RevisionSchedule]:
        reference = as_of or datetime.now(timezone.utc)
        # Compare in Python: SQLite drops tzinfo, so SQL-side comparison is unreliable.
        return [s for s in self.list_schedules_by_user(user_id) if s.is_due(reference)]

    def update_schedule(self, schedule: RevisionSchedule) -> RevisionSchedule:
        model = (
            self._session.get(RevisionScheduleModel, schedule.id)
            if schedule.id is not None
            else None
        )
        if model is None:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {schedule.id} was not found."
            )
        self._apply_schedule(model, schedule)
        model.updated_at = datetime.now(timezone.utc)
        self._session.commit()
        self._session.refresh(model)
        return self._to_schedule(model)

    def delete_schedule(self, schedule_id: int) -> bool:
        model = self._session.get(RevisionScheduleModel, schedule_id)
        if model is None:
            return False
        # Explicit child deletes keep cascade behaviour on engines without FK enforcement.
        self._session.execute(
            delete(ReviewRecordModel).where(ReviewRecordModel.schedule_id == schedule_id)
        )
        self._session.execute(
            delete(FlashcardModel).where(FlashcardModel.schedule_id == schedule_id)
        )
        self._session.delete(model)
        self._session.commit()
        return True

    def _require_schedule(self, schedule_id: int) -> None:
        if self._session.get(RevisionScheduleModel, schedule_id) is None:
            raise RevisionScheduleNotFoundError(
                f"Revision schedule with ID {schedule_id} was not found."
            )

    def add_review_record(self, record: ReviewRecord) -> ReviewRecord:
        self._require_schedule(record.schedule_id)
        model = ReviewRecordModel(
            schedule_id=record.schedule_id,
            user_id=record.user_id,
            outcome=record.outcome,
            scheduled_for=record.scheduled_for,
            previous_state=record.previous_state,
            new_state=record.new_state,
            previous_interval_days=record.previous_interval_days,
            new_interval_days=record.new_interval_days,
            score_percentage=record.score_percentage,
            assessment_attempt_id=record.assessment_attempt_id,
            reviewed_at=record.reviewed_at,
        )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_record(model)

    def list_review_records(self, schedule_id: int, user_id: int) -> list[ReviewRecord]:
        stmt = (
            select(ReviewRecordModel)
            .where(
                ReviewRecordModel.schedule_id == schedule_id,
                ReviewRecordModel.user_id == user_id,
            )
            .order_by(ReviewRecordModel.reviewed_at.desc(), ReviewRecordModel.id.desc())
        )
        return [self._to_record(m) for m in self._session.scalars(stmt).all()]

    def add_flashcard(self, flashcard: Flashcard) -> Flashcard:
        self._require_schedule(flashcard.schedule_id)
        model = FlashcardModel(
            schedule_id=flashcard.schedule_id,
            user_id=flashcard.user_id,
            topic_id=flashcard.topic_id,
            front=flashcard.front,
            back=flashcard.back,
            created_at=flashcard.created_at,
        )
        self._session.add(model)
        self._session.commit()
        self._session.refresh(model)
        return self._to_flashcard(model)

    def replace_flashcards(
        self, schedule_id: int, user_id: int, flashcards: list[Flashcard]
    ) -> list[Flashcard]:
        self._require_schedule(schedule_id)
        self._session.execute(
            delete(FlashcardModel).where(
                FlashcardModel.schedule_id == schedule_id,
                FlashcardModel.user_id == user_id,
            )
        )
        models: list[FlashcardModel] = []
        for card in flashcards:
            model = FlashcardModel(
                schedule_id=schedule_id,
                user_id=user_id,
                topic_id=card.topic_id,
                front=card.front,
                back=card.back,
                created_at=card.created_at,
            )
            self._session.add(model)
            models.append(model)
        self._session.commit()
        for model in models:
            self._session.refresh(model)
        return [self._to_flashcard(m) for m in models]

    def list_flashcards(self, schedule_id: int, user_id: int) -> list[Flashcard]:
        stmt = (
            select(FlashcardModel)
            .where(FlashcardModel.schedule_id == schedule_id, FlashcardModel.user_id == user_id)
            .order_by(FlashcardModel.created_at, FlashcardModel.id)
        )
        return [self._to_flashcard(m) for m in self._session.scalars(stmt).all()]

    def delete_flashcard(self, flashcard_id: int, user_id: int) -> bool:
        model = self._session.get(FlashcardModel, flashcard_id)
        if model is None or model.user_id != user_id:
            return False
        self._session.delete(model)
        self._session.commit()
        return True
