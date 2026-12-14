"""Tests for in-app notification persistence, deduplication, and background due scanning."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import tempfile
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, close_all_sessions, sessionmaker
from sqlalchemy.pool import StaticPool

from masar.application.interfaces.repositories.notification_repository import (
    NotificationRepository,
)
from masar.application.services.notification_service import NotificationService
from masar.application.services.revision_service import RevisionService
from masar.config.settings import Settings
from masar.domain.exceptions.notification import (
    DuplicateNotificationError,
    NotificationAccessDeniedError,
    NotificationNotFoundError,
)
from masar.domain.models.journey import Journey
from masar.domain.models.notification import Notification
from masar.domain.models.revision import RevisionSchedule
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic
from masar.domain.models.user import User
from masar.infrastructure.database.models import Base
from masar.infrastructure.database.session import get_engine
from masar.infrastructure.repositories.database import (
    SqlJourneyRepository,
    SqlNotificationRepository,
    SqlRevisionRepository,
    SqlSectionRepository,
    SqlTopicRepository,
    SqlUserRepository,
)
from masar.infrastructure.repositories.in_memory import (
    InMemoryJourneyRepository,
    InMemoryNotificationRepository,
    InMemoryRevisionRepository,
    InMemorySectionRepository,
    InMemoryTopicRepository,
)
from masar.infrastructure.repositories.json import JsonNotificationRepository
from masar.presentation.api.app import create_app

T0 = datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc)


class TestNotificationRepositories(unittest.TestCase):
    """Verify NotificationRepository contract and cycle deduplication across adapters."""

    def _run_contract(
        self,
        repo: NotificationRepository,
        *,
        user_a: int,
        user_b: int,
        schedule_a_id: int | None,
        schedule_b_id: int | None,
    ) -> None:
        n1 = repo.add(
            Notification(
                user_id=user_a,
                title="Revision due: Transactions",
                message="Your topic is ready for review.",
                schedule_id=schedule_a_id,
                target_type="topic",
                target_id=10,
                due_cycle_at=T0,
                created_at=T0,
            )
        )
        assert n1.id is not None
        self.assertTrue(
            repo.exists_for_due_cycle(user_a, schedule_a_id or 0, T0)
        )

        # Duplicate for same user + schedule + due_cycle_at rejected.
        with self.assertRaises(DuplicateNotificationError):
            repo.add(
                Notification(
                    user_id=user_a,
                    title="Dup",
                    message="Dup",
                    schedule_id=schedule_a_id,
                    target_type="topic",
                    target_id=10,
                    due_cycle_at=T0,
                )
            )

        # Separate user and next due cycle are allowed independently.
        n2 = repo.add(
            Notification(
                user_id=user_b,
                title="User B due",
                message="Ready",
                schedule_id=schedule_b_id,
                target_type="topic",
                target_id=10,
                due_cycle_at=T0,
                created_at=T0 + timedelta(seconds=1),
            )
        )
        n3 = repo.add(
            Notification(
                user_id=user_a,
                title="Next cycle due",
                message="Cycle 2",
                schedule_id=schedule_a_id,
                target_type="topic",
                target_id=10,
                due_cycle_at=T0 + timedelta(days=3),
                created_at=T0 + timedelta(days=3),
            )
        )
        assert n2.id and n3.id

        self.assertEqual([n.id for n in repo.list_by_user(user_a)], [n3.id, n1.id])
        self.assertEqual(repo.count_unread(user_a), 2)
        self.assertEqual(repo.count_unread(user_b), 1)

        n1.mark_read(read_at=T0 + timedelta(hours=1))
        repo.update(n1)
        self.assertEqual(repo.count_unread(user_a), 1)
        self.assertEqual([n.id for n in repo.list_by_user(user_a, unread_only=True)], [n3.id])

        # User A mark_all_read does not affect User B.
        self.assertEqual(repo.mark_all_read(user_a, T0 + timedelta(hours=2)), 1)
        self.assertEqual(repo.count_unread(user_a), 0)
        self.assertEqual(repo.count_unread(user_b), 1)

    def test_in_memory_and_json_notification_repositories(self) -> None:
        self._run_contract(
            InMemoryNotificationRepository(),
            user_a=1,
            user_b=2,
            schedule_a_id=1,
            schedule_b_id=2,
        )
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "notif.json"
            self._run_contract(
                JsonNotificationRepository(path),
                user_a=1,
                user_b=2,
                schedule_a_id=1,
                schedule_b_id=2,
            )

    def test_sql_notification_repository(self) -> None:
        engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=engine)
        session: Session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
        try:
            u1 = SqlUserRepository(session).add(User(email="n1@example.com", hashed_password="h"))
            u2 = SqlUserRepository(session).add(User(email="n2@example.com", hashed_password="h"))
            j = SqlJourneyRepository(session).add(Journey(title="J", user_id=u1.id))
            s = SqlSectionRepository(session).add(Section(journey_id=j.id or 1, title="S"))
            t = SqlTopicRepository(session).add(Topic(section_id=s.id or 1, title="T"))
            rev_repo = SqlRevisionRepository(session)
            s1 = rev_repo.add_schedule(
                RevisionSchedule(
                    user_id=u1.id or 1,
                    journey_id=j.id or 1,
                    target_type="topic",
                    target_id=t.id or 1,
                    next_review_at=T0,
                )
            )
            s2 = rev_repo.add_schedule(
                RevisionSchedule(
                    user_id=u2.id or 2,
                    journey_id=j.id or 1,
                    target_type="topic",
                    target_id=t.id or 1,
                    next_review_at=T0,
                )
            )
            self._run_contract(
                SqlNotificationRepository(session),
                user_a=u1.id or 1,
                user_b=u2.id or 2,
                schedule_a_id=s1.id,
                schedule_b_id=s2.id,
            )
        finally:
            session.close()
            Base.metadata.drop_all(bind=engine)


class TestNotificationServiceAndWorker(unittest.TestCase):
    """Verify due scanning, deduplication across review cycles, ownership, and FastAPI worker."""

    def test_scan_deduplicates_per_due_cycle_and_reschedules_next_cycle(self) -> None:
        journey_repo = InMemoryJourneyRepository()
        section_repo = InMemorySectionRepository()
        topic_repo = InMemoryTopicRepository()
        rev_repo = InMemoryRevisionRepository()
        notif_repo = InMemoryNotificationRepository()

        j = journey_repo.add(Journey(title="Systems", user_id=1))
        s = section_repo.add(Section(journey_id=j.id or 1, title="Storage"))
        t = topic_repo.add(Topic(section_id=s.id or 1, title="B-Trees", is_completed=True))
        assert t.id and j.id

        sched = rev_repo.add_schedule(
            RevisionSchedule(
                user_id=1,
                journey_id=j.id,
                target_type="topic",
                target_id=t.id,
                next_review_at=T0 + timedelta(days=1),
            )
        )
        rev_svc = RevisionService(rev_repo, topic_repo, section_repo, journey_repo)
        notif_svc = NotificationService(
            notif_repo, rev_repo, topic_repo, section_repo, journey_repo
        )

        # Future schedule does NOT produce notification.
        self.assertEqual(notif_svc.scan_due_revisions_and_notify(as_of=T0), [])

        # Once due, repeated scans produce ONLY ONE notification.
        due_time = T0 + timedelta(days=1, minutes=5)
        first_batch = notif_svc.scan_due_revisions_and_notify(as_of=due_time)
        self.assertEqual(len(first_batch), 1)
        self.assertEqual(first_batch[0].target_id, t.id)
        self.assertNotIn(str(sched.next_review_at.year), first_batch[0].message)

        second_batch = notif_svc.scan_due_revisions_and_notify(
            as_of=due_time + timedelta(hours=3)
        )
        self.assertEqual(second_batch, [])
        self.assertEqual(notif_svc.get_unread_count(1), 1)

        # User 2 cannot read or mark User 1's notification read.
        nid = first_batch[0].id or 0
        with self.assertRaises(NotificationAccessDeniedError):
            notif_svc.mark_as_read(nid, user_id=2)
        with self.assertRaises(NotificationNotFoundError):
            notif_svc.mark_as_read(99999, user_id=1)

        # Completing review advances schedule; once the NEW due date arrives, a fresh notice fires.
        updated, _ = rev_svc.record_review(
            1, "topic", t.id, "good", reviewed_at=due_time
        )
        notif_svc.mark_schedule_due_notifications_read(1, updated.id or 0, read_at=due_time)
        self.assertEqual(notif_svc.get_unread_count(1), 0)

        next_batch = notif_svc.scan_due_revisions_and_notify(as_of=updated.next_review_at)
        self.assertEqual(len(next_batch), 1)
        self.assertEqual(notif_svc.get_unread_count(1), 1)

    def test_fastapi_lifespan_background_worker_generates_due_notifications(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "worker.db"
            db_url = f"sqlite:///{db_path}"
            settings = Settings(
                environment="testing",
                strict_auth=False,
                storage_type="database",
                database_url=db_url,
                enable_background_revision_worker=True,
                revision_check_interval_seconds=60.0,
            )
            try:
                app = create_app(settings=settings)
                with TestClient(app) as client:
                    # Seed a schedule that is already due so startup scan detects it.
                    me = client.get("/auth/me")
                    user_id = me.json()["id"]
                    j = client.post("/journeys", json={"title": "Worker J", "description": "D"}).json()
                    sec = client.post(
                        "/sections", json={"journey_id": j["id"], "title": "S1"}
                    ).json()
                    top = client.post(
                        "/topics", json={"section_id": sec["id"], "title": "Concurrency"}
                    ).json()
                    client.patch(f"/topics/{top['id']}/complete")

                    # Move next_review_at to past and trigger a scan via worker helper.
                    rev_repo = app.state.revision_service._revision_repo
                    sched = rev_repo.get_schedule_for_target(user_id, "topic", top["id"])
                    assert sched is not None
                    sched.next_review_at = datetime.now(timezone.utc) - timedelta(hours=1)
                    rev_repo.update_schedule(sched)

                    # Re-enter lifespan startup scan with a second app instance sharing the same DB.
                close_all_sessions()
                app2 = create_app(settings=settings)
                with TestClient(app2) as client2:
                    notes = client2.get("/notifications").json()
                    self.assertTrue(any(n["target_id"] == top["id"] for n in notes))
            finally:
                close_all_sessions()
                get_engine(db_url).dispose()


if __name__ == "__main__":
    unittest.main()
