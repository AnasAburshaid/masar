"""Tests for revision domain models, persistence adapters, and migration 006."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import tempfile
import unittest

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from masar.application.interfaces.repositories.revision_repository import RevisionRepository
from masar.domain.exceptions.base import EmptyFieldError, InvalidIdError
from masar.domain.exceptions.revision import (
    DuplicateRevisionScheduleError,
    InvalidRevisionDataError,
    RevisionAccessDeniedError,
    RevisionScheduleNotFoundError,
)
from masar.domain.models.journey import Journey
from masar.domain.models.revision import Flashcard, ReviewRecord, RevisionSchedule
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic
from masar.domain.models.user import User
from masar.infrastructure.database.models import Base
from masar.infrastructure.repositories.database import (
    SqlJourneyRepository,
    SqlRevisionRepository,
    SqlSectionRepository,
    SqlTopicRepository,
    SqlUserRepository,
)
from masar.infrastructure.repositories.in_memory import InMemoryRevisionRepository
from masar.infrastructure.repositories.json import JsonRevisionRepository

NOW = datetime(2026, 12, 13, 12, 0, tzinfo=timezone.utc)


class TestRevisionDomainModels(unittest.TestCase):
    def test_schedule_validation_and_defaults(self) -> None:
        schedule = RevisionSchedule(
            user_id=1, journey_id=2, target_type=" Topic ", target_id=3, next_review_at=NOW
        )
        self.assertEqual(schedule.target_type, "topic")
        self.assertEqual(schedule.state, "new")
        self.assertTrue(schedule.is_topic_target)

        with self.assertRaises(InvalidRevisionDataError):
            RevisionSchedule(user_id=1, journey_id=2, target_type="journey", target_id=3)
        with self.assertRaises(InvalidRevisionDataError):
            RevisionSchedule(
                user_id=1, journey_id=2, target_type="topic", target_id=3, state="bogus"
            )
        with self.assertRaises(InvalidRevisionDataError):
            RevisionSchedule(
                user_id=1, journey_id=2, target_type="topic", target_id=3, ease_factor=1.0
            )
        with self.assertRaises(InvalidRevisionDataError):
            RevisionSchedule(
                user_id=1, journey_id=2, target_type="topic", target_id=3, interval_days=-1
            )
        with self.assertRaises(InvalidIdError):
            RevisionSchedule(user_id=0, journey_id=2, target_type="topic", target_id=3)

    def test_schedule_due_and_ownership(self) -> None:
        schedule = RevisionSchedule(
            user_id=1, journey_id=1, target_type="section", target_id=1, next_review_at=NOW
        )
        self.assertTrue(schedule.is_due(NOW))
        self.assertFalse(schedule.is_due(NOW - timedelta(seconds=1)))
        schedule.verify_ownership(1)
        with self.assertRaises(RevisionAccessDeniedError):
            schedule.verify_ownership(2)

    def test_review_record_validation(self) -> None:
        record = ReviewRecord(
            schedule_id=1, user_id=1, outcome="Good", scheduled_for=NOW, score_percentage=80.0
        )
        self.assertEqual(record.outcome, "good")
        with self.assertRaises(InvalidRevisionDataError):
            ReviewRecord(schedule_id=1, user_id=1, outcome="perfect", scheduled_for=NOW)
        with self.assertRaises(InvalidRevisionDataError):
            ReviewRecord(
                schedule_id=1, user_id=1, outcome="good", scheduled_for=NOW, score_percentage=101
            )
        with self.assertRaises(RevisionAccessDeniedError):
            record.verify_ownership(9)

    def test_flashcard_validation(self) -> None:
        card = Flashcard(schedule_id=1, user_id=1, front=" Q? ", back=" A ")
        self.assertEqual((card.front, card.back), ("Q?", "A"))
        with self.assertRaises(EmptyFieldError):
            Flashcard(schedule_id=1, user_id=1, front="  ", back="A")
        with self.assertRaises(RevisionAccessDeniedError):
            card.verify_ownership(2)


class TestRevisionRepositories(unittest.TestCase):
    def _run_contract(
        self,
        repo: RevisionRepository,
        *,
        user_a: int,
        user_b: int,
        journey_id: int,
        topic_id: int,
        section_id: int,
    ) -> None:
        # Two users reviewing the SAME topic get independent schedules.
        sched_a = repo.add_schedule(
            RevisionSchedule(
                user_id=user_a,
                journey_id=journey_id,
                target_type="topic",
                target_id=topic_id,
                next_review_at=NOW,
            )
        )
        sched_b = repo.add_schedule(
            RevisionSchedule(
                user_id=user_b,
                journey_id=journey_id,
                target_type="topic",
                target_id=topic_id,
                next_review_at=NOW + timedelta(days=5),
            )
        )
        section_sched = repo.add_schedule(
            RevisionSchedule(
                user_id=user_a,
                journey_id=journey_id,
                target_type="section",
                target_id=section_id,
                next_review_at=NOW + timedelta(days=1),
            )
        )
        assert sched_a.id and sched_b.id and section_sched.id
        self.assertNotEqual(sched_a.id, sched_b.id)

        # One schedule per user per target.
        with self.assertRaises(DuplicateRevisionScheduleError):
            repo.add_schedule(
                RevisionSchedule(
                    user_id=user_a, journey_id=journey_id, target_type="topic", target_id=topic_id
                )
            )

        # Topic and section ids live in separate namespaces.
        fetched = repo.get_schedule_for_target(user_a, "section", section_id)
        assert fetched is not None
        self.assertEqual(fetched.id, section_sched.id)
        self.assertEqual(fetched.target_type, "section")
        self.assertIsNone(repo.get_schedule_for_target(user_b, "section", section_id))

        # Listing is user-scoped.
        self.assertEqual(
            [s.id for s in repo.list_schedules_by_user(user_a)], [sched_a.id, section_sched.id]
        )
        self.assertEqual([s.id for s in repo.list_schedules_by_user(user_b)], [sched_b.id])
        self.assertEqual(len(repo.list_schedules_by_journey(journey_id, user_a)), 2)
        self.assertEqual([s.id for s in repo.list_due_schedules(user_a, NOW)], [sched_a.id])
        self.assertEqual(repo.list_due_schedules(user_b, NOW), [])

        # Updating A's scheduling state does not touch B's schedule.
        sched_a.state = "review"
        sched_a.interval_days = 6
        sched_a.repetitions = 2
        sched_a.next_review_at = NOW + timedelta(days=6)
        sched_a.last_reviewed_at = NOW
        repo.update_schedule(sched_a)
        reloaded_a = repo.get_schedule_by_id(sched_a.id)
        reloaded_b = repo.get_schedule_by_id(sched_b.id)
        assert reloaded_a is not None and reloaded_b is not None
        self.assertEqual((reloaded_a.state, reloaded_a.interval_days), ("review", 6))
        self.assertEqual(reloaded_a.last_reviewed_at, NOW)
        self.assertEqual((reloaded_b.state, reloaded_b.interval_days), ("new", 0))

        missing = RevisionSchedule(
            user_id=user_a, journey_id=journey_id, target_type="topic", target_id=999, id=9999
        )
        with self.assertRaises(RevisionScheduleNotFoundError):
            repo.update_schedule(missing)

        # Review history is append-only: multiple reviews coexist.
        for offset, outcome in enumerate(["again", "good", "easy"]):
            repo.add_review_record(
                ReviewRecord(
                    schedule_id=sched_a.id,
                    user_id=user_a,
                    outcome=outcome,
                    scheduled_for=NOW,
                    previous_state="learning",
                    new_state="review",
                    previous_interval_days=offset,
                    new_interval_days=offset + 1,
                    score_percentage=50.0 + offset,
                    reviewed_at=NOW + timedelta(hours=offset),
                )
            )
        history = repo.list_review_records(sched_a.id, user_a)
        self.assertEqual([r.outcome for r in history], ["easy", "good", "again"])
        self.assertEqual(len({r.id for r in history}), 3)
        self.assertEqual(history[0].score_percentage, 52.0)
        self.assertEqual(repo.list_review_records(sched_a.id, user_b), [])
        self.assertEqual(repo.list_review_records(sched_b.id, user_b), [])
        with self.assertRaises(RevisionScheduleNotFoundError):
            repo.add_review_record(
                ReviewRecord(schedule_id=9999, user_id=user_a, outcome="good", scheduled_for=NOW)
            )

        # Flashcards are linked to learning content and user-scoped.
        card = repo.add_flashcard(
            Flashcard(
                schedule_id=sched_a.id,
                user_id=user_a,
                topic_id=topic_id,
                front="What is ACID?",
                back="Atomicity, Consistency, Isolation, Durability",
            )
        )
        assert card.id
        cards = repo.list_flashcards(sched_a.id, user_a)
        self.assertEqual([c.topic_id for c in cards], [topic_id])
        self.assertEqual(repo.list_flashcards(sched_a.id, user_b), [])
        replaced = repo.replace_flashcards(
            sched_a.id,
            user_a,
            [
                Flashcard(
                    schedule_id=sched_a.id,
                    user_id=user_a,
                    topic_id=topic_id,
                    front="Replaced front",
                    back="Replaced back",
                )
            ],
        )
        self.assertEqual([c.front for c in replaced], ["Replaced front"])
        self.assertEqual(len(repo.list_flashcards(sched_a.id, user_a)), 1)
        self.assertFalse(repo.delete_flashcard(replaced[0].id or 0, user_b))
        self.assertTrue(repo.delete_flashcard(replaced[0].id or 0, user_a))
        self.assertEqual(repo.list_flashcards(sched_a.id, user_a), [])

        # Deleting A's schedule cascades A's data only.
        repo.add_flashcard(Flashcard(schedule_id=sched_a.id, user_id=user_a, front="f", back="b"))
        repo.add_review_record(
            ReviewRecord(schedule_id=sched_b.id, user_id=user_b, outcome="hard", scheduled_for=NOW)
        )
        self.assertTrue(repo.delete_schedule(sched_a.id))
        self.assertFalse(repo.delete_schedule(sched_a.id))
        self.assertIsNone(repo.get_schedule_by_id(sched_a.id))
        self.assertEqual(repo.list_review_records(sched_a.id, user_a), [])
        self.assertEqual(repo.list_flashcards(sched_a.id, user_a), [])
        self.assertEqual(len(repo.list_review_records(sched_b.id, user_b)), 1)

    def test_in_memory_repository_contract(self) -> None:
        self._run_contract(
            InMemoryRevisionRepository(),
            user_a=1, user_b=2, journey_id=1, topic_id=10, section_id=10,
        )

    def test_json_repository_contract_and_persistence(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "data.json"
            repo = JsonRevisionRepository(path)
            self._run_contract(
                repo, user_a=1, user_b=2, journey_id=1, topic_id=10, section_id=10
            )
            reopened = JsonRevisionRepository(path)
            self.assertEqual(len(reopened.list_schedules_by_user(2)), 1)
            self.assertEqual(len(reopened.list_review_records(2, 2)), 1)

    def test_sql_repository_contract(self) -> None:
        engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=engine)
        session: Session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
        try:
            alice = SqlUserRepository(session).add(User(email="a@example.com", hashed_password="h"))
            bob = SqlUserRepository(session).add(User(email="b@example.com", hashed_password="h"))
            journey = SqlJourneyRepository(session).add(Journey(title="J", user_id=alice.id))
            section = SqlSectionRepository(session).add(
                Section(journey_id=journey.id or 1, title="S")
            )
            topic = SqlTopicRepository(session).add(Topic(section_id=section.id or 1, title="T"))
            self._run_contract(
                SqlRevisionRepository(session),
                user_a=alice.id or 1,
                user_b=bob.id or 2,
                journey_id=journey.id or 1,
                topic_id=topic.id or 1,
                section_id=section.id or 1,
            )
        finally:
            session.close()
            Base.metadata.drop_all(bind=engine)

    def test_alembic_migration_006_upgrade_and_downgrade(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "alembic_revision.db"
            cfg = Config("alembic.ini")
            cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_path}")
            command.upgrade(cfg, "head")
            engine = create_engine(f"sqlite:///{db_path}")
            try:
                tables = set(inspect(engine).get_table_names())
                self.assertTrue(
                    {
                        "revision_schedules",
                        "review_records",
                        "flashcards",
                        "revision_sessions",
                        "notifications",
                    }
                    <= tables
                )
                cols_007 = {col["name"] for col in inspect(engine).get_columns("revision_schedules")}
                self.assertIn("revision_assessment_id", cols_007)
                command.downgrade(cfg, "007")
                tables_007 = set(inspect(engine).get_table_names())
                self.assertNotIn("revision_sessions", tables_007)
                self.assertNotIn("notifications", tables_007)
                command.downgrade(cfg, "006")
                cols_006 = {col["name"] for col in inspect(engine).get_columns("revision_schedules")}
                self.assertNotIn("revision_assessment_id", cols_006)
                command.downgrade(cfg, "005")
                tables_after = set(inspect(engine).get_table_names())
                self.assertFalse(
                    {"revision_schedules", "review_records", "flashcards"} & tables_after
                )
                self.assertIn("assessments", tables_after)
            finally:
                engine.dispose()


if __name__ == "__main__":
    unittest.main()
