"""Service, lifecycle, and API non-leakage tests for spaced repetition scheduling."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import tempfile
import unittest

from fastapi.testclient import TestClient
from sqlalchemy.orm import close_all_sessions

from masar.application.schemas.revision import (
    RevisionDueItemSchema,
    ReviewRecordResponseSchema,
)
from masar.application.services.revision_service import RevisionService
from masar.application.services.topic_service import TopicService
from masar.config.settings import Settings
from masar.domain.exceptions.revision import (
    InvalidRevisionDataError,
    RevisionAccessDeniedError,
)
from masar.domain.models.assessment import Assessment, AssessmentAttempt, AssessmentQuestion
from masar.domain.models.journey import Journey
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic
from masar.infrastructure.database.session import get_engine
from masar.infrastructure.repositories.in_memory import (
    InMemoryAssessmentRepository,
    InMemoryJourneyRepository,
    InMemoryRevisionRepository,
    InMemorySectionRepository,
    InMemoryTopicRepository,
)
from masar.presentation.api.app import create_app


class TestRevisionServiceAndLifecycle(unittest.TestCase):
    """Verify learning-progress lifecycle hooks, multi-user isolation, and review history."""

    def setUp(self) -> None:
        self.journey_repo = InMemoryJourneyRepository()
        self.section_repo = InMemorySectionRepository()
        self.topic_repo = InMemoryTopicRepository()
        self.revision_repo = InMemoryRevisionRepository()
        self.assessment_repo = InMemoryAssessmentRepository()

        self.revision_service = RevisionService(
            revision_repository=self.revision_repo,
            topic_repository=self.topic_repo,
            section_repository=self.section_repo,
            journey_repository=self.journey_repo,
            assessment_repository=self.assessment_repo,
        )
        self.topic_service = TopicService(
            topic_repository=self.topic_repo,
            section_repository=self.section_repo,
            journey_repository=self.journey_repo,
            revision_service=self.revision_service,
        )

    def test_topic_and_section_completion_create_initial_schedules(self) -> None:
        journey = self.journey_repo.add(Journey(title="Backend", user_id=1))
        section = self.section_repo.add(Section(journey_id=journey.id or 1, title="Auth"))
        t1 = self.topic_repo.add(Topic(section_id=section.id or 1, title="JWT"))
        t2 = self.topic_repo.add(Topic(section_id=section.id or 1, title="OAuth2"))
        assert t1.id and t2.id and section.id

        # Completing first topic schedules t1 only (section still incomplete).
        self.topic_service.set_topic_completion(t1.id, True, user_id=1)
        t1_sched = self.revision_service.get_schedule_for_target(1, "topic", t1.id)
        self.assertIsNotNone(t1_sched)
        assert t1_sched is not None
        self.assertEqual(t1_sched.state, "new")
        self.assertIsNone(self.revision_service.get_schedule_for_target(1, "section", section.id))

        # Completing remaining topic makes the section eligible and schedules it.
        self.topic_service.set_topic_completion(t2.id, True, user_id=1)
        sec_sched = self.revision_service.get_schedule_for_target(1, "section", section.id)
        self.assertIsNotNone(sec_sched)
        assert sec_sched is not None
        self.assertGreater(sec_sched.next_review_at, sec_sched.created_at)

        # Marking an unreviewed topic pending removes unreviewed schedules; adding & completing keeps reviewed ones intact.
        self.revision_service.record_review(
            1, "topic", t1.id, "good", reviewed_at=t1_sched.next_review_at
        )
        self.topic_service.set_topic_completion(t1.id, False, user_id=1)
        # t1 has review history, so its schedule & history MUST NOT be wiped.
        self.assertIsNotNone(self.revision_service.get_schedule_for_target(1, "topic", t1.id))
        self.assertEqual(len(self.revision_service.get_review_history(1, "topic", t1.id)), 1)
        # section was unreviewed, so marking a topic pending prunes the unreviewed section schedule.
        self.assertIsNone(self.revision_service.get_schedule_for_target(1, "section", section.id))

    def test_two_users_reviewing_same_topic_keep_independent_schedules(self) -> None:
        # Shared journey (user_id=None template/content scenario) with one completed topic.
        journey = self.journey_repo.add(Journey(title="Algorithms", user_id=None))
        section = self.section_repo.add(Section(journey_id=journey.id or 1, title="Graphs"))
        topic = self.topic_repo.add(
            Topic(section_id=section.id or 1, title="BFS", is_completed=True)
        )
        assert topic.id

        t0 = datetime(2026, 12, 14, 10, 0, tzinfo=timezone.utc)
        sched_u1 = self.revision_service.ensure_schedule_for_target(
            1, "topic", topic.id, eligible_at=t0
        )
        sched_u2 = self.revision_service.ensure_schedule_for_target(
            2, "topic", topic.id, eligible_at=t0
        )
        self.assertNotEqual(sched_u1.id, sched_u2.id)

        # User 1 succeeds with Easy; User 2 struggles with Again.
        upd_u1, rec_u1 = self.revision_service.record_review(
            1, "topic", topic.id, "easy", reviewed_at=sched_u1.next_review_at, score_percentage=98.0
        )
        upd_u2, rec_u2 = self.revision_service.record_review(
            2, "topic", topic.id, "again", reviewed_at=sched_u2.next_review_at, score_percentage=35.0
        )

        self.assertEqual(upd_u1.state, "review")
        self.assertEqual(upd_u2.state, "learning")
        self.assertGreater(upd_u1.interval_days, upd_u2.interval_days)
        self.assertGreater(upd_u1.next_review_at, upd_u2.next_review_at)
        self.assertEqual(rec_u1.outcome, "easy")
        self.assertEqual(rec_u2.outcome, "again")

        # Repeated review for User 1 leaves User 2 untouched.
        upd_u1_second, _ = self.revision_service.record_review(
            1, "topic", topic.id, "good", reviewed_at=upd_u1.next_review_at
        )
        self.assertEqual(upd_u1_second.repetitions, 2)
        u2_reloaded = self.revision_service.get_schedule_for_target(2, "topic", topic.id)
        assert u2_reloaded is not None
        self.assertEqual(u2_reloaded.repetitions, 0)
        self.assertEqual(u2_reloaded.lapses, 1)
        self.assertEqual(len(self.revision_service.get_review_history(1, "topic", topic.id)), 2)
        self.assertEqual(len(self.revision_service.get_review_history(2, "topic", topic.id)), 1)

        # User 2 cannot complete reviews against User 1's schedule ID.
        assert upd_u1.id is not None
        with self.assertRaises(RevisionAccessDeniedError):
            self.revision_service.record_review_by_schedule_id(upd_u1.id, 2, "good")

    def test_assessment_attempt_performance_drives_initial_and_review_schedules(self) -> None:
        journey = self.journey_repo.add(Journey(title="Databases", user_id=1))
        section = self.section_repo.add(Section(journey_id=journey.id or 1, title="Indexes"))
        topic = self.topic_repo.add(Topic(section_id=section.id or 1, title="B-Trees"))
        assert topic.id

        q = AssessmentQuestion(
            prompt="What balances a B-Tree?",
            options=["Depth", "Height", "Width", "Hashing"],
            correct_option_index=1,
            explanation="All leaves stay at uniform depth.",
            tested_concept="B-Tree invariants",
        )
        assessment = self.assessment_repo.add_assessment(
            Assessment(topic_id=topic.id, user_id=1, title="B-Tree Quiz", questions=[q])
        )
        attempt = self.assessment_repo.add_attempt(
            AssessmentAttempt(
                assessment_id=assessment.id or 1,
                user_id=1,
                score=1,
                total_questions=1,
                percentage=95.0,
                passed=True,
                status="completed",
                submitted_at=datetime(2026, 12, 14, 8, 0, tzinfo=timezone.utc),
            )
        )
        attempt_other_user = self.assessment_repo.add_attempt(
            AssessmentAttempt(
                assessment_id=assessment.id or 1,
                user_id=2,
                score=0,
                total_questions=1,
                percentage=0.0,
                passed=False,
                status="completed",
            )
        )

        # Completing topic picks up user 1's 95% score -> longer initial interval (3 days).
        self.topic_service.set_topic_completion(topic.id, True, user_id=1)
        sched = self.revision_service.get_schedule_for_target(1, "topic", topic.id)
        assert sched is not None
        self.assertEqual(sched.interval_days, 3)

        # Overdue review pulls score_percentage automatically from assessment_attempt_id.
        overdue_time = sched.next_review_at + timedelta(days=4)
        _, rec = self.revision_service.record_review(
            1,
            "topic",
            topic.id,
            "good",
            reviewed_at=overdue_time,
            assessment_attempt_id=attempt.id,
        )
        self.assertEqual(rec.score_percentage, 95.0)
        self.assertEqual(rec.assessment_attempt_id, attempt.id)

        # Reject accessing another user's attempt or scheduling an uncompleted topic.
        assert attempt_other_user.id is not None
        with self.assertRaises(RevisionAccessDeniedError):
            self.revision_service.record_review(
                1, "topic", topic.id, "good", assessment_attempt_id=attempt_other_user.id
            )
        uncompleted = self.topic_repo.add(Topic(section_id=section.id or 1, title="Hash Indexes"))
        assert uncompleted.id
        with self.assertRaises(InvalidRevisionDataError):
            self.revision_service.ensure_schedule_for_target(1, "topic", uncompleted.id)

    def test_user_facing_schemas_and_apis_hide_future_revision_dates(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "rev_api.db"
            db_url = f"sqlite:///{db_path}"
            settings = Settings(
                environment="testing",
                strict_auth=False,
                storage_type="database",
                database_url=db_url,
            )
            try:
                app = create_app(settings=settings)
                client = TestClient(app)

                journey_resp = client.post(
                    "/journeys", json={"title": "Systems", "description": "OS"}
                )
                self.assertEqual(journey_resp.status_code, 201)
                journey_id = journey_resp.json()["id"]

                sec_resp = client.post(
                    "/sections", json={"journey_id": journey_id, "title": "Concurrency"}
                )
                self.assertEqual(sec_resp.status_code, 201)
                section_id = sec_resp.json()["id"]

                t_resp = client.post(
                    "/topics", json={"section_id": section_id, "title": "Mutexes"}
                )
                self.assertEqual(t_resp.status_code, 201)
                topic_id = t_resp.json()["id"]

                # Completing via existing API triggers initial hidden schedule without exposing due dates.
                comp_resp = client.patch(f"/topics/{topic_id}/complete")
                self.assertEqual(comp_resp.status_code, 200)
                topic_payload = comp_resp.json()
                self.assertNotIn("next_review_at", topic_payload)
                self.assertNotIn("due_at", topic_payload)

                prog_resp = client.get(f"/journeys/{journey_id}/progress")
                self.assertEqual(prog_resp.status_code, 200)
                self.assertNotIn("next_review_at", prog_resp.text)

                # Verify initial schedules were persisted and are NOT due yet at creation time, then due tomorrow.
                rev_service: RevisionService = app.state.revision_service
                me_resp = client.get("/auth/me")
                self.assertEqual(me_resp.status_code, 200)
                user_id = me_resp.json()["id"]

                sched = rev_service.get_schedule_for_target(user_id, "topic", topic_id)
                self.assertIsNotNone(sched)
                assert sched is not None
                self.assertEqual(
                    rev_service.list_due_revisions(user_id, as_of=sched.created_at), []
                )
                due_tomorrow = rev_service.list_due_revisions(
                    user_id, as_of=sched.created_at + timedelta(days=2)
                )
                self.assertEqual(len(due_tomorrow), 2)  # Both topic and completed section are now due

                # User-facing revision DTOs intentionally omit next_review_at / scheduled_for / interval_days.
                dto_dict = RevisionDueItemSchema.from_domain(sched).model_dump()
                self.assertNotIn("next_review_at", dto_dict)
                self.assertNotIn("interval_days", dto_dict)

                _, rec = rev_service.record_review(
                    user_id, "topic", topic_id, "good", reviewed_at=sched.next_review_at
                )
                rec_dict = ReviewRecordResponseSchema.from_domain(rec).model_dump()
                self.assertNotIn("scheduled_for", rec_dict)
                self.assertNotIn("new_interval_days", rec_dict)
                self.assertNotIn("next_review_at", rec_dict)
            finally:
                close_all_sessions()
                get_engine(db_url).dispose()


if __name__ == "__main__":
    unittest.main()
