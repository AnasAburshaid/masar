"""End-to-end API and signal-mapping tests for revision sessions, MCQs, flashcards, and notifications (#92)."""

from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import tempfile
import unittest

from fastapi.testclient import TestClient
from sqlalchemy.orm import close_all_sessions

from masar.config.settings import Settings
from masar.domain.exceptions.revision import InvalidRevisionDataError
from masar.domain.services.spaced_repetition import combine_review_signals
from masar.infrastructure.ai.mock_provider import MockAIProvider
from masar.infrastructure.database.session import get_engine
from masar.presentation.api.app import create_app


class TestSignalCombination(unittest.TestCase):
    """Verify deterministic mapping of flashcard ratings and MCQ scores to FSRS outcomes."""

    def test_combine_review_signals_modes(self) -> None:
        # 1. Combined MCQ + flashcards (MCQ weighted 60%, flashcards 40%).
        self.assertEqual(
            combine_review_signals(flashcard_outcomes=["easy", "easy"], score_percentage=95.0),
            ("easy", 95.0),
        )
        self.assertEqual(
            combine_review_signals(flashcard_outcomes=["again", "again"], score_percentage=40.0),
            ("again", 40.0),
        )
        # Borderline 60% MCQ (hard=2) + good/good flashcards (3.0) => 0.6*2 + 0.4*3 = 2.4 -> hard
        self.assertEqual(
            combine_review_signals(flashcard_outcomes=["good", "good"], score_percentage=60.0),
            ("hard", 60.0),
        )
        # 2. MCQ-only signal.
        self.assertEqual(combine_review_signals(score_percentage=85.0), ("good", 85.0))
        # 3. Flashcards-only signal.
        outcome, score = combine_review_signals(flashcard_outcomes=["good", "easy"])
        self.assertEqual(outcome, "easy")
        self.assertAlmostEqual(score or 0.0, 83.33, places=2)
        # 4. Explicit self-rating fallback.
        self.assertEqual(combine_review_signals(explicit_outcome="hard"), ("hard", None))
        # 5. Missing any signal fails validation cleanly.
        with self.assertRaises(InvalidRevisionDataError):
            combine_review_signals()


class TestRevisionAndNotificationsAPI(unittest.TestCase):
    """End-to-end API integration tests covering Issue #92 requirements & isolation."""

    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.temp_dir.name) / "revision_api.db"
        self.db_url = f"sqlite:///{self.db_path}"
        self.settings = Settings(
            environment="testing",
            strict_auth=True,
            storage_type="database",
            database_url=self.db_url,
            ai_provider="mock",
            enable_background_revision_worker=False,
        )
        self.app = create_app(settings=self.settings)
        self.mock_provider = MockAIProvider()
        self.app.state.ai_service._provider = self.mock_provider
        self.client = TestClient(self.app)

        self.token_a = self._register_and_login("alice_rev@example.com", "StrongPass123!")
        self.token_b = self._register_and_login("bob_rev@example.com", "StrongPass123!")
        self.headers_a = {"Authorization": f"Bearer {self.token_a}"}
        self.headers_b = {"Authorization": f"Bearer {self.token_b}"}

    def tearDown(self) -> None:
        close_all_sessions()
        get_engine(self.db_url).dispose()
        self.temp_dir.cleanup()

    def _register_and_login(self, email: str, password: str) -> str:
        reg = self.client.post("/auth/register", json={"email": email, "password": password})
        self.assertEqual(reg.status_code, 201)
        login = self.client.post("/auth/login", json={"email": email, "password": password})
        self.assertEqual(login.status_code, 200)
        return str(login.json()["access_token"])

    @staticmethod
    def _assert_no_future_dates(payload: object) -> None:
        serialized = json.dumps(payload)
        for forbidden in ("next_review_at", "scheduled_for", "due_cycle_at", "interval_days"):
            assert forbidden not in serialized, f"Found hidden schedule field '{forbidden}' in {serialized}"

    def test_full_revision_session_lifecycle_and_notifications(self) -> None:
        # 1. Setup journey, section, topic + note, then mark topic completed.
        j = self.client.post(
            "/journeys",
            json={"title": "Distributed Databases", "description": "Internals"},
            headers=self.headers_a,
        ).json()
        sec = self.client.post(
            "/sections",
            json={"journey_id": j["id"], "title": "Concurrency"},
            headers=self.headers_a,
        ).json()
        topic = self.client.post(
            "/topics",
            json={"section_id": sec["id"], "title": "MVCC"},
            headers=self.headers_a,
        ).json()
        self.client.post(
            "/notes",
            json={"topic_id": topic["id"], "content": "Readers never block writers using snapshots."},
            headers=self.headers_a,
        )
        self.client.patch(f"/topics/{topic['id']}/complete", headers=self.headers_a)

        # Future schedule is NOT due immediately and does not expose future dates.
        due_empty = self.client.get("/revision/due", headers=self.headers_a)
        self.assertEqual(due_empty.status_code, 200)
        self.assertEqual(due_empty.json(), [])

        # 2. Generate & retrieve flashcards and short MCQ revision quiz (with reuse).
        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "ok",
                    "flashcards": [
                        {
                            "front": "How does MVCC avoid read locks?",
                            "back": "Readers see a snapshot of committed tuple versions.",
                            "topic_id": topic["id"],
                        },
                        {
                            "front": "What prevents dirty reads?",
                            "back": "Transaction ID visibility checks (xmin/xmax).",
                            "topic_id": topic["id"],
                        },
                    ],
                }
            )
        )
        fc_gen = self.client.post(
            f"/revision/targets/topic/{topic['id']}/flashcards/generate",
            json={"flashcard_count": 2},
            headers=self.headers_a,
        )
        self.assertEqual(fc_gen.status_code, 200)
        cards = fc_gen.json()
        self.assertEqual(len(cards), 2)
        self._assert_no_future_dates(cards)

        fc_get = self.client.get(
            f"/revision/targets/topic/{topic['id']}/flashcards",
            headers=self.headers_a,
        )
        self.assertEqual(fc_get.status_code, 200)
        self.assertEqual(len(fc_get.json()), 2)

        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "ok",
                    "title": "MVCC Quick Revision",
                    "questions": [
                        {
                            "prompt": "Why do readers not block writers in MVCC?",
                            "options": [
                                "Snapshot tuple versions",
                                "Global table lock",
                                "Disabled transactions",
                                "Manual flushing",
                            ],
                            "correct_option_index": 0,
                            "explanation": "Snapshots let readers inspect prior committed tuples.",
                            "tested_concept": "Snapshot Isolation",
                            "difficulty": "medium",
                        }
                    ],
                }
            )
        )
        quiz_gen = self.client.post(
            f"/revision/targets/topic/{topic['id']}/quiz/generate",
            json={"question_count": 1, "difficulty": "medium"},
            headers=self.headers_a,
        )
        self.assertEqual(quiz_gen.status_code, 200)
        quiz = quiz_gen.json()
        self.assertEqual(len(quiz["questions"]), 1)
        self.assertNotIn("correct_option_index", quiz["questions"][0])
        self.assertNotIn("explanation", quiz["questions"][0])

        quiz_get = self.client.get(
            f"/revision/targets/topic/{topic['id']}/quiz",
            headers=self.headers_a,
        )
        self.assertEqual(quiz_get.status_code, 200)

        # 3. Advance topic schedule into due state and run background notification scan twice.
        me_a = self.client.get("/auth/me", headers=self.headers_a).json()
        rev_repo = self.app.state.revision_service._revision_repo
        sched = rev_repo.get_schedule_for_target(me_a["id"], "topic", topic["id"])
        assert sched is not None
        sched.next_review_at = datetime.now(timezone.utc) - timedelta(hours=2)
        rev_repo.update_schedule(sched)

        self.app.state.notification_service.scan_due_revisions_and_notify()
        self.app.state.notification_service.scan_due_revisions_and_notify()

        # Due list shows the topic; notifications contain exactly 1 deduplicated item.
        due_resp = self.client.get("/revision/due", headers=self.headers_a)
        self.assertEqual(due_resp.status_code, 200)
        due_items = due_resp.json()
        self.assertEqual(len(due_items), 1)
        self.assertEqual(due_items[0]["target_title"], "MVCC")
        self.assertEqual(due_items[0]["journey_title"], "Distributed Databases")
        self.assertTrue(due_items[0]["has_flashcards"])
        self.assertTrue(due_items[0]["has_quiz"])
        self._assert_no_future_dates(due_items)

        notif_resp = self.client.get("/notifications", headers=self.headers_a)
        self.assertEqual(notif_resp.status_code, 200)
        notifs = notif_resp.json()
        self.assertEqual(len(notifs), 1)
        self.assertFalse(notifs[0]["is_read"])
        self._assert_no_future_dates(notifs)

        unread_resp = self.client.get("/notifications/unread-count", headers=self.headers_a)
        self.assertEqual(unread_resp.json()["unread_count"], 1)

        # User B sees ZERO due items and ZERO notifications, and cannot touch User A's resources.
        self.assertEqual(self.client.get("/revision/due", headers=self.headers_b).json(), [])
        self.assertEqual(self.client.get("/notifications", headers=self.headers_b).json(), [])
        self.assertEqual(
            self.client.patch(
                f"/notifications/{notifs[0]['id']}/read", headers=self.headers_b
            ).status_code,
            403,
        )

        # 4. Start revision session, submit flashcard recall ratings, submit MCQ quiz, and complete session.
        sess_start = self.client.post(
            f"/revision/targets/topic/{topic['id']}/sessions",
            headers=self.headers_a,
        )
        self.assertEqual(sess_start.status_code, 201)
        session = sess_start.json()
        sid = session["id"]
        self._assert_no_future_dates(session)

        # User B cannot access User A's session.
        self.assertEqual(
            self.client.get(f"/revision/sessions/{sid}", headers=self.headers_b).status_code,
            403,
        )

        # Resuming returns the same in-progress session.
        resumed = self.client.post(
            f"/revision/targets/topic/{topic['id']}/sessions",
            headers=self.headers_a,
        )
        self.assertEqual(resumed.json()["id"], sid)

        rated = self.client.post(
            f"/revision/sessions/{sid}/flashcards/rate",
            json={
                "ratings": [
                    {"flashcard_id": cards[0]["id"], "outcome": "easy"},
                    {"flashcard_id": cards[1]["id"], "outcome": "good"},
                ]
            },
            headers=self.headers_a,
        )
        self.assertEqual(rated.status_code, 200)
        self.assertEqual(len(rated.json()["flashcard_ratings"]), 2)

        q_id = quiz["questions"][0]["id"]
        quiz_sub = self.client.post(
            f"/revision/sessions/{sid}/quiz/submit",
            json={"answers": [{"question_id": q_id, "selected_option_index": 0}]},
            headers=self.headers_a,
        )
        self.assertEqual(quiz_sub.status_code, 200)
        self.assertEqual(quiz_sub.json()["attempt_result"]["percentage"], 100.0)
        self._assert_no_future_dates(quiz_sub.json())

        completed = self.client.post(
            f"/revision/sessions/{sid}/complete",
            json={},
            headers=self.headers_a,
        )
        self.assertEqual(completed.status_code, 200)
        comp_payload = completed.json()
        self.assertEqual(comp_payload["session"]["status"], "completed")
        self.assertEqual(comp_payload["review"]["outcome"], "easy")
        self.assertEqual(comp_payload["review"]["score_percentage"], 100.0)
        self.assertEqual(comp_payload["schedule"]["state"], "review")
        self.assertEqual(comp_payload["schedule"]["repetitions"], 1)
        self._assert_no_future_dates(comp_payload)

        # Schedule is no longer due and notification is marked read; history contains the completed review.
        self.assertEqual(self.client.get("/revision/due", headers=self.headers_a).json(), [])
        self.assertEqual(
            self.client.get("/notifications/unread-count", headers=self.headers_a).json()["unread_count"],
            0,
        )
        hist = self.client.get(
            f"/revision/targets/topic/{topic['id']}/history",
            headers=self.headers_a,
        )
        self.assertEqual(hist.status_code, 200)
        self.assertEqual(len(hist.json()), 1)
        self._assert_no_future_dates(hist.json())

        # Unauthenticated requests return 401.
        self.assertEqual(self.client.get("/revision/due").status_code, 401)
        self.assertEqual(self.client.get("/notifications").status_code, 401)

    def test_mark_notification_read_endpoints(self) -> None:
        j = self.client.post(
            "/journeys", json={"title": "Auth", "description": ""}, headers=self.headers_a
        ).json()
        sec = self.client.post(
            "/sections", json={"journey_id": j["id"], "title": "JWT"}, headers=self.headers_a
        ).json()
        t = self.client.post(
            "/topics", json={"section_id": sec["id"], "title": "Signatures"}, headers=self.headers_a
        ).json()
        self.client.patch(f"/topics/{t['id']}/complete", headers=self.headers_a)

        me_a = self.client.get("/auth/me", headers=self.headers_a).json()
        rev_repo = self.app.state.revision_service._revision_repo
        for target_type, tid in (("topic", t["id"]), ("section", sec["id"])):
            sched = rev_repo.get_schedule_for_target(me_a["id"], target_type, tid)
            assert sched is not None
            sched.next_review_at = datetime.now(timezone.utc) - timedelta(minutes=10)
            rev_repo.update_schedule(sched)

        self.app.state.notification_service.scan_due_revisions_and_notify()
        all_notes = self.client.get("/notifications", headers=self.headers_a).json()
        self.assertEqual(len(all_notes), 2)

        # Mark first read explicitly.
        mark_one = self.client.patch(
            f"/notifications/{all_notes[0]['id']}/read", headers=self.headers_a
        )
        self.assertEqual(mark_one.status_code, 200)
        self.assertTrue(mark_one.json()["is_read"])
        self.assertEqual(
            len(self.client.get("/notifications?unread_only=true", headers=self.headers_a).json()),
            1,
        )

        # Mark remaining read via /read-all.
        mark_all = self.client.post("/notifications/read-all", headers=self.headers_a)
        self.assertEqual(mark_all.status_code, 200)
        self.assertEqual(mark_all.json()["marked_count"], 1)
        self.assertEqual(
            self.client.get("/notifications/unread-count", headers=self.headers_a).json()["unread_count"],
            0,
        )


class TestRevisionEndToEndJsonStorage(unittest.TestCase):
    """Verify full stack works end-to-end with the default JSON storage backend as well."""

    def test_json_storage_revision_and_notification_roundtrip(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            data_path = Path(tmpdir) / "masar_e2e.json"
            settings = Settings(
                environment="testing",
                strict_auth=True,
                storage_type="json",
                data_file=data_path,
                ai_provider="mock",
                enable_background_revision_worker=False,
            )
            app = create_app(settings=settings)
            mock_provider = MockAIProvider()
            app.state.ai_service._provider = mock_provider
            client = TestClient(app)

            client.post("/auth/register", json={"email": "json_u@example.com", "password": "Password123!"})
            token = client.post(
                "/auth/login", json={"email": "json_u@example.com", "password": "Password123!"}
            ).json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            j = client.post("/journeys", json={"title": "Go", "description": "Concurrency"}, headers=headers).json()
            s = client.post("/sections", json={"journey_id": j["id"], "title": "Channels"}, headers=headers).json()
            t = client.post("/topics", json={"section_id": s["id"], "title": "Select Statement"}, headers=headers).json()
            client.post("/notes", json={"topic_id": t["id"], "content": "Multiplexes channel ops."}, headers=headers)
            client.patch(f"/topics/{t['id']}/complete", headers=headers)

            mock_provider.enqueue_response(
                json.dumps(
                    {
                        "status": "ok",
                        "flashcards": [
                            {"front": "What does select do?", "back": "Waits on multiple channel operations.", "topic_id": t["id"]}
                        ],
                    }
                )
            )
            self.assertEqual(
                client.post(
                    f"/revision/targets/topic/{t['id']}/flashcards/generate",
                    json={"flashcard_count": 1},
                    headers=headers,
                ).status_code,
                200,
            )

            me = client.get("/auth/me", headers=headers).json()
            rev_repo = app.state.revision_service._revision_repo
            sched = rev_repo.get_schedule_for_target(me["id"], "topic", t["id"])
            assert sched is not None
            sched.next_review_at = datetime.now(timezone.utc) - timedelta(hours=1)
            rev_repo.update_schedule(sched)

            app.state.notification_service.scan_due_revisions_and_notify()
            due = client.get("/revision/due", headers=headers).json()
            self.assertEqual(len(due), 1)
            self.assertEqual(len(client.get("/notifications?unread_only=true", headers=headers).json()), 1)

            sess = client.post(f"/revision/targets/topic/{t['id']}/sessions", headers=headers).json()
            cards = client.get(f"/revision/targets/topic/{t['id']}/flashcards", headers=headers).json()
            client.post(
                f"/revision/sessions/{sess['id']}/flashcards/rate",
                json={"ratings": [{"flashcard_id": cards[0]["id"], "outcome": "good"}]},
                headers=headers,
            )
            done = client.post(f"/revision/sessions/{sess['id']}/complete", json={}, headers=headers)
            self.assertEqual(done.status_code, 200)
            self.assertEqual(done.json()["schedule"]["state"], "review")
            self.assertEqual(client.get("/revision/due", headers=headers).json(), [])
            self.assertEqual(len(client.get(f"/revision/targets/topic/{t['id']}/history", headers=headers).json()), 1)
            self.assertTrue(data_path.exists())


if __name__ == "__main__":
    unittest.main()
