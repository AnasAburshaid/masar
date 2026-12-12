"""End-to-end integration tests for complete assessment lifecycle, history, retakes, and persistence."""

import json
from pathlib import Path
import tempfile
import unittest
from fastapi.testclient import TestClient
from sqlalchemy.orm import close_all_sessions

from masar.config.settings import Settings
from masar.infrastructure.ai.mock_provider import MockAIProvider
from masar.infrastructure.database.session import get_engine
from masar.presentation.api.app import create_app


def _sample_quiz_payload() -> str:
    return json.dumps(
        {
            "title": "Database Indexing Deep Dive",
            "questions": [
                {
                    "prompt": "Why does a B+Tree store data pointers only in leaf nodes?",
                    "options": [
                        "To increase internal node fan-out and keep tree height shallow",
                        "To encrypt secondary indexes automatically",
                        "To avoid maintaining sorted order across leaf pages",
                        "To disable page splits during inserts",
                    ],
                    "correct_option_index": 0,
                    "explanation": "Omitting row payloads from internal nodes increases fan-out and minimizes disk reads.",
                    "tested_concept": "B+Tree Internal Fan-Out",
                    "difficulty": "medium",
                },
                {
                    "prompt": "For an index on (tenant_id, created_at), which filter benefits most from leftmost prefix?",
                    "options": [
                        "WHERE created_at >= '2026-01-01'",
                        "WHERE tenant_id = 42 AND created_at >= '2026-01-01'",
                        "WHERE LOWER(tenant_id) = '42'",
                        "WHERE tenant_id IS NOT NULL OR created_at IS NOT NULL",
                    ],
                    "correct_option_index": 1,
                    "explanation": "Filtering on the leading column tenant_id enables narrow range traversal on created_at.",
                    "tested_concept": "Composite Index Ordering",
                    "difficulty": "medium",
                },
                {
                    "prompt": "What defines a covering index for a SELECT query?",
                    "options": [
                        "Every column referenced by the query exists in the index",
                        "The table uses hash partitioning on the primary key",
                        "The index excludes nullable columns",
                        "The query runs inside a SERIALIZABLE transaction",
                    ],
                    "correct_option_index": 0,
                    "explanation": "A covering index contains all selected and filtered columns so index-only scans avoid heap lookups.",
                    "tested_concept": "Covering Indexes",
                    "difficulty": "hard",
                },
            ],
        }
    )


class TestAssessmentEndToEndFlow(unittest.TestCase):
    """End-to-end test spanning generation, submission, feedback, history, retakes, and restart survival."""

    def test_complete_assessment_lifecycle_retakes_persistence_and_isolation(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_url = f"sqlite:///{Path(tmpdir) / 'masar_e2e.db'}"
            base_settings = Settings(
                storage_type="database",
                database_url=db_url,
                ai_provider="mock",
                strict_auth=True,
                jwt_secret_key="e" * 32,
            )

            app_instance_1 = create_app(base_settings)
            client_1 = TestClient(app_instance_1)

            try:
                # 1. Register User A and User B
                client_1.post(
                    "/auth/register",
                    json={"email": "learner_a@example.com", "password": "Password123!"},
                )
                token_a = client_1.post(
                    "/auth/login",
                    json={"email": "learner_a@example.com", "password": "Password123!"},
                ).json()["access_token"]
                headers_a = {"Authorization": f"Bearer {token_a}"}

                client_1.post(
                    "/auth/register",
                    json={"email": "learner_b@example.com", "password": "Password123!"},
                )
                token_b = client_1.post(
                    "/auth/login",
                    json={"email": "learner_b@example.com", "password": "Password123!"},
                ).json()["access_token"]
                headers_b = {"Authorization": f"Bearer {token_b}"}

                # 2. Build curriculum + notes for User A
                journey_id = client_1.post(
                    "/journeys",
                    json={"title": "Data Engineering", "description": "Storage & Indexes"},
                    headers=headers_a,
                ).json()["id"]
                section_id = client_1.post(
                    "/sections",
                    json={"journey_id": journey_id, "title": "Storage Engines"},
                    headers=headers_a,
                ).json()["id"]
                topic_id = client_1.post(
                    "/topics",
                    json={"section_id": section_id, "title": "B+Tree & Covering Indexes"},
                    headers=headers_a,
                ).json()["id"]
                client_1.post(
                    "/notes",
                    json={
                        "topic_id": topic_id,
                        "content": "Index-only scans require visibility map coverage as well as columns.",
                    },
                    headers=headers_a,
                )

                # 3. Generate assessment via MockAIProvider (verified context, zero answer leakage)
                provider = app_instance_1.state.ai_service._provider
                assert isinstance(provider, MockAIProvider)
                provider.enqueue_response(_sample_quiz_payload())

                gen_res = client_1.post(
                    f"/topics/{topic_id}/assessments/generate",
                    json={"question_count": 3, "difficulty": "medium"},
                    headers=headers_a,
                )
                self.assertEqual(gen_res.status_code, 201)
                assessment = gen_res.json()
                assessment_id = assessment["id"]
                q_ids = [q["id"] for q in assessment["questions"]]
                for q in assessment["questions"]:
                    self.assertNotIn("correct_option_index", q)
                    self.assertNotIn("explanation", q)

                # 4. Attempt #1: answer 1/3 correctly (failed: 33.33%)
                att1_id = client_1.post(
                    f"/assessments/{assessment_id}/attempts",
                    headers=headers_a,
                ).json()["id"]
                sub1 = client_1.post(
                    f"/assessments/attempts/{att1_id}/submit",
                    json={
                        "answers": [
                            {"question_id": q_ids[0], "selected_option_index": 0},  # correct (0)
                            {"question_id": q_ids[1], "selected_option_index": 0},  # incorrect (1)
                            {"question_id": q_ids[2], "selected_option_index": 2},  # incorrect (0)
                        ]
                    },
                    headers=headers_a,
                )
                self.assertEqual(sub1.status_code, 200)
                res1 = sub1.json()
                self.assertEqual(res1["score"], 1)
                self.assertAlmostEqual(res1["percentage"], 33.33, places=2)
                self.assertFalse(res1["passed"])
                self.assertEqual(len(res1["results"]), 3)
                self.assertTrue(res1["results"][0]["is_correct"])
                self.assertFalse(res1["results"][1]["is_correct"])
                self.assertEqual(res1["results"][1]["correct_option_index"], 1)
                self.assertEqual(res1["results"][1]["tested_concept"], "Composite Index Ordering")
                self.assertIn("leading column tenant_id", res1["results"][1]["explanation"])

                # 5. Retake Attempt #2: answer 3/3 correctly (passed: 100%)
                att2_id = client_1.post(
                    f"/assessments/{assessment_id}/attempts",
                    headers=headers_a,
                ).json()["id"]
                self.assertNotEqual(att1_id, att2_id)
                sub2 = client_1.post(
                    f"/assessments/attempts/{att2_id}/submit",
                    json={
                        "answers": [
                            {"question_id": q_ids[0], "selected_option_index": 0},
                            {"question_id": q_ids[1], "selected_option_index": 1},
                            {"question_id": q_ids[2], "selected_option_index": 0},
                        ]
                    },
                    headers=headers_a,
                )
                self.assertEqual(sub2.status_code, 200)
                self.assertEqual(sub2.json()["score"], 3)
                self.assertEqual(sub2.json()["percentage"], 100.0)
                self.assertTrue(sub2.json()["passed"])

                # Simulate fresh backend startup + fresh login session (persistence across refresh/re-login)
                close_all_sessions()
                app_instance_2 = create_app(base_settings)
                client_2 = TestClient(app_instance_2)

                relogin_a = client_2.post(
                    "/auth/login",
                    json={"email": "learner_a@example.com", "password": "Password123!"},
                ).json()["access_token"]
                relogin_headers_a = {"Authorization": f"Bearer {relogin_a}"}

                relogin_b = client_2.post(
                    "/auth/login",
                    json={"email": "learner_b@example.com", "password": "Password123!"},
                ).json()["access_token"]
                relogin_headers_b = {"Authorization": f"Bearer {relogin_b}"}

                # 6. Verify both attempts remain intact without Attempt #1 being overwritten
                history_res = client_2.get(
                    f"/assessments/{assessment_id}/attempts",
                    headers=relogin_headers_a,
                )
                self.assertEqual(history_res.status_code, 200)
                history = history_res.json()
                self.assertEqual(len(history), 2)
                scores_by_id = {entry["id"]: entry["score"] for entry in history}
                self.assertEqual(scores_by_id, {att1_id: 1, att2_id: 3})

                persisted_att1 = client_2.get(
                    f"/assessments/attempts/{att1_id}",
                    headers=relogin_headers_a,
                )
                self.assertEqual(persisted_att1.status_code, 200)
                self.assertEqual(persisted_att1.json()["score"], 1)
                self.assertEqual(len(persisted_att1.json()["results"]), 3)
                self.assertIn("fan-out", persisted_att1.json()["results"][0]["explanation"])

                persisted_att2 = client_2.get(
                    f"/assessments/attempts/{att2_id}",
                    headers=relogin_headers_a,
                )
                self.assertEqual(persisted_att2.status_code, 200)
                self.assertEqual(persisted_att2.json()["score"], 3)
                self.assertTrue(persisted_att2.json()["passed"])

                # 7. Verify User B cannot access User A's assessment history or results
                self.assertEqual(
                    client_2.get(
                        f"/assessments/{assessment_id}/attempts",
                        headers=relogin_headers_b,
                    ).status_code,
                    403,
                )
                self.assertEqual(
                    client_2.get(
                        f"/assessments/attempts/{att1_id}",
                        headers=relogin_headers_b,
                    ).status_code,
                    403,
                )
                self.assertEqual(
                    client_2.get(
                        f"/assessments/attempts/{att2_id}",
                        headers=relogin_headers_b,
                    ).status_code,
                    403,
                )
            finally:
                close_all_sessions()
                get_engine(db_url).dispose()


if __name__ == "__main__":
    unittest.main()
