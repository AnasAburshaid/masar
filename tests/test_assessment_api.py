"""Integration tests for Assessment REST API and attempt lifecycle endpoints."""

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


def _mock_quiz_json(
    *,
    count: int = 2,
    difficulty: str = "medium",
    title: str = "Transactions & Isolation Quiz",
) -> str:
    questions = []
    for idx in range(count):
        questions.append(
            {
                "prompt": f"Question {idx + 1}: Which isolation anomaly occurs when uncommitted writes are read?",
                "options": [
                    f"Dirty Read ({idx})",
                    f"Lost Update ({idx})",
                    f"Phantom Read ({idx})",
                    f"Deadlock ({idx})",
                ],
                "correct_option_index": idx % 4,
                "explanation": f"Explanation for question {idx + 1}.",
                "tested_concept": f"Concept {idx + 1}",
                "difficulty": difficulty,
            }
        )
    return json.dumps({"title": title, "questions": questions})


class TestAssessmentAPI(unittest.TestCase):
    """Integration test suite verifying assessment generation, retrieval, attempts, scoring, and ownership."""

    def setUp(self) -> None:
        self.settings = Settings(
            storage_type="in_memory",
            ai_provider="mock",
            strict_auth=True,
            jwt_secret_key="b" * 32,
        )
        self.app = create_app(self.settings)
        self.client = TestClient(self.app)

        # Register and authenticate User A
        self.client.post(
            "/auth/register",
            json={"email": "alice_api@example.com", "password": "Password123!"},
        )
        token_a = self.client.post(
            "/auth/login",
            json={"email": "alice_api@example.com", "password": "Password123!"},
        ).json()["access_token"]
        self.headers_a = {"Authorization": f"Bearer {token_a}"}

        # Register and authenticate User B
        self.client.post(
            "/auth/register",
            json={"email": "bob_api@example.com", "password": "Password123!"},
        )
        token_b = self.client.post(
            "/auth/login",
            json={"email": "bob_api@example.com", "password": "Password123!"},
        ).json()["access_token"]
        self.headers_b = {"Authorization": f"Bearer {token_b}"}

        # Build curriculum hierarchy for User A
        j_res = self.client.post(
            "/journeys",
            json={"title": "PostgreSQL Internals", "description": "MVCC and locking"},
            headers=self.headers_a,
        )
        self.journey_id = j_res.json()["id"]

        s_res = self.client.post(
            "/sections",
            json={"journey_id": self.journey_id, "title": "Concurrency Control"},
            headers=self.headers_a,
        )
        self.section_id = s_res.json()["id"]

        t_res = self.client.post(
            "/topics",
            json={"section_id": self.section_id, "title": "Isolation Levels"},
            headers=self.headers_a,
        )
        self.topic_id = t_res.json()["id"]

        self.client.post(
            "/notes",
            json={
                "topic_id": self.topic_id,
                "content": "Serializable prevents write skew anomalies.",
            },
            headers=self.headers_a,
        )

    def _enqueue_mock_ai(self, content: str) -> None:
        provider = self.app.state.ai_service._provider
        assert isinstance(provider, MockAIProvider)
        provider.enqueue_response(content)

    def test_unauthenticated_requests_are_rejected(self) -> None:
        res = self.client.post(
            f"/topics/{self.topic_id}/assessments/generate",
            json={"question_count": 2, "difficulty": "medium"},
        )
        self.assertEqual(res.status_code, 401)
        self.assertEqual(self.client.get("/assessments").status_code, 401)
        self.assertEqual(self.client.get("/assessments/1").status_code, 401)

    def test_generate_retrieve_attempt_submit_and_history_lifecycle(self) -> None:
        # 1. Generate assessment for topic (q0 correct=0, q1 correct=1, q2 correct=2)
        self._enqueue_mock_ai(_mock_quiz_json(count=3, difficulty="hard"))
        gen_res = self.client.post(
            f"/topics/{self.topic_id}/assessments/generate",
            json={"question_count": 3, "difficulty": "hard"},
            headers=self.headers_a,
        )
        self.assertEqual(gen_res.status_code, 201)
        assessment_data = gen_res.json()
        assessment_id = assessment_data["id"]
        self.assertEqual(assessment_data["topic_id"], self.topic_id)
        self.assertEqual(assessment_data["title"], "Transactions & Isolation Quiz")
        self.assertEqual(assessment_data["total_questions"], 3)
        self.assertEqual(len(assessment_data["questions"]), 3)

        # Ensure correct answers and explanations are NOT exposed before submission
        for q in assessment_data["questions"]:
            self.assertNotIn("correct_option_index", q)
            self.assertNotIn("explanation", q)
            self.assertEqual(len(q["options"]), 4)
            self.assertEqual(q["difficulty"], "hard")

        # 2. Retrieve assessment and list by topic / user
        get_res = self.client.get(f"/assessments/{assessment_id}", headers=self.headers_a)
        self.assertEqual(get_res.status_code, 200)
        for q in get_res.json()["questions"]:
            self.assertNotIn("correct_option_index", q)
            self.assertNotIn("explanation", q)

        topic_list_res = self.client.get(
            f"/topics/{self.topic_id}/assessments", headers=self.headers_a
        )
        self.assertEqual(topic_list_res.status_code, 200)
        self.assertEqual([a["id"] for a in topic_list_res.json()], [assessment_id])

        user_list_res = self.client.get("/assessments", headers=self.headers_a)
        self.assertEqual(user_list_res.status_code, 200)
        self.assertEqual([a["id"] for a in user_list_res.json()], [assessment_id])

        # 3. Start attempt
        start_res = self.client.post(
            f"/assessments/{assessment_id}/attempts", headers=self.headers_a
        )
        self.assertEqual(start_res.status_code, 201)
        attempt_summary = start_res.json()
        attempt_id = attempt_summary["id"]
        self.assertEqual(attempt_summary["assessment_id"], assessment_id)
        self.assertEqual(attempt_summary["status"], "in_progress")
        self.assertEqual(attempt_summary["total_questions"], 3)
        self.assertIsNone(attempt_summary["submitted_at"])

        # Reading an in-progress attempt must not expose answers or explanations
        in_progress_res = self.client.get(
            f"/assessments/attempts/{attempt_id}", headers=self.headers_a
        )
        self.assertEqual(in_progress_res.status_code, 200)
        self.assertEqual(in_progress_res.json()["status"], "in_progress")
        self.assertEqual(in_progress_res.json()["results"], [])

        # 4. Submit answers (2 correct out of 3 => 66.67%, passed=False)
        q_ids = [q["id"] for q in assessment_data["questions"]]
        submit_res = self.client.post(
            f"/assessments/attempts/{attempt_id}/submit",
            json={
                "answers": [
                    {"question_id": q_ids[0], "selected_option_index": 0},  # correct (0)
                    {"question_id": q_ids[1], "selected_option_index": 1},  # correct (1)
                    {"question_id": q_ids[2], "selected_option_index": 0},  # wrong (2)
                ]
            },
            headers=self.headers_a,
        )
        self.assertEqual(submit_res.status_code, 200)
        result_data = submit_res.json()
        self.assertEqual(result_data["status"], "completed")
        self.assertEqual(result_data["score"], 2)
        self.assertEqual(result_data["total_questions"], 3)
        self.assertAlmostEqual(result_data["percentage"], 66.67, places=2)
        self.assertFalse(result_data["passed"])
        self.assertIsNotNone(result_data["submitted_at"])
        self.assertEqual(len(result_data["results"]), 3)
        self.assertTrue(result_data["results"][0]["is_correct"])
        self.assertEqual(result_data["results"][2]["correct_option_index"], 2)
        self.assertEqual(result_data["results"][2]["selected_option_index"], 0)
        self.assertFalse(result_data["results"][2]["is_correct"])
        self.assertIn("Explanation for question 3", result_data["results"][2]["explanation"])

        # 5. Retrieve completed attempt results & history
        fetched_result = self.client.get(
            f"/assessments/attempts/{attempt_id}", headers=self.headers_a
        )
        self.assertEqual(fetched_result.status_code, 200)
        self.assertEqual(fetched_result.json()["score"], 2)
        self.assertEqual(len(fetched_result.json()["results"]), 3)

        history_res = self.client.get(
            f"/assessments/{assessment_id}/attempts", headers=self.headers_a
        )
        self.assertEqual(history_res.status_code, 200)
        self.assertEqual(len(history_res.json()), 1)
        self.assertEqual(history_res.json()[0]["id"], attempt_id)
        self.assertEqual(history_res.json()[0]["status"], "completed")

        # 6. Second attempt passing 100% (3/3)
        attempt2_id = self.client.post(
            f"/assessments/{assessment_id}/attempts", headers=self.headers_a
        ).json()["id"]
        submit2_res = self.client.post(
            f"/assessments/attempts/{attempt2_id}/submit",
            json={
                "answers": [
                    {"question_id": q_ids[0], "selected_option_index": 0},
                    {"question_id": q_ids[1], "selected_option_index": 1},
                    {"question_id": q_ids[2], "selected_option_index": 2},
                ]
            },
            headers=self.headers_a,
        )
        self.assertEqual(submit2_res.status_code, 200)
        self.assertEqual(submit2_res.json()["score"], 3)
        self.assertEqual(submit2_res.json()["percentage"], 100.0)
        self.assertTrue(submit2_res.json()["passed"])

        # History now contains both attempts
        history_res_2 = self.client.get(
            f"/assessments/{assessment_id}/attempts", headers=self.headers_a
        )
        self.assertEqual(len(history_res_2.json()), 2)

    def test_invalid_answers_and_invalid_attempt_states_are_rejected(self) -> None:
        self._enqueue_mock_ai(_mock_quiz_json(count=2, difficulty="medium"))
        assessment_data = self.client.post(
            f"/topics/{self.topic_id}/assessments/generate",
            json={"question_count": 2, "difficulty": "medium"},
            headers=self.headers_a,
        ).json()
        assessment_id = assessment_data["id"]
        q_ids = [q["id"] for q in assessment_data["questions"]]

        attempt_id = self.client.post(
            f"/assessments/{assessment_id}/attempts", headers=self.headers_a
        ).json()["id"]

        # Incomplete answers (only 1 of 2 questions answered)
        incomplete_res = self.client.post(
            f"/assessments/attempts/{attempt_id}/submit",
            json={"answers": [{"question_id": q_ids[0], "selected_option_index": 0}]},
            headers=self.headers_a,
        )
        self.assertEqual(incomplete_res.status_code, 422)

        # Duplicate question IDs
        dup_res = self.client.post(
            f"/assessments/attempts/{attempt_id}/submit",
            json={
                "answers": [
                    {"question_id": q_ids[0], "selected_option_index": 0},
                    {"question_id": q_ids[0], "selected_option_index": 1},
                ]
            },
            headers=self.headers_a,
        )
        self.assertEqual(dup_res.status_code, 422)

        # Question ID not in this assessment
        foreign_res = self.client.post(
            f"/assessments/attempts/{attempt_id}/submit",
            json={
                "answers": [
                    {"question_id": q_ids[0], "selected_option_index": 0},
                    {"question_id": 99999, "selected_option_index": 1},
                ]
            },
            headers=self.headers_a,
        )
        self.assertEqual(foreign_res.status_code, 422)

        # Out-of-bounds option index
        bad_opt_res = self.client.post(
            f"/assessments/attempts/{attempt_id}/submit",
            json={
                "answers": [
                    {"question_id": q_ids[0], "selected_option_index": 0},
                    {"question_id": q_ids[1], "selected_option_index": 4},
                ]
            },
            headers=self.headers_a,
        )
        self.assertEqual(bad_opt_res.status_code, 422)

        # Valid submission succeeds
        ok_res = self.client.post(
            f"/assessments/attempts/{attempt_id}/submit",
            json={
                "answers": [
                    {"question_id": q_ids[0], "selected_option_index": 0},
                    {"question_id": q_ids[1], "selected_option_index": 1},
                ]
            },
            headers=self.headers_a,
        )
        self.assertEqual(ok_res.status_code, 200)

        # Re-submitting an already completed attempt is rejected
        resubmit_res = self.client.post(
            f"/assessments/attempts/{attempt_id}/submit",
            json={
                "answers": [
                    {"question_id": q_ids[0], "selected_option_index": 0},
                    {"question_id": q_ids[1], "selected_option_index": 1},
                ]
            },
            headers=self.headers_a,
        )
        self.assertEqual(resubmit_res.status_code, 422)

    def test_ownership_not_found_and_delete_isolation(self) -> None:
        self._enqueue_mock_ai(_mock_quiz_json(count=2))
        assessment_data = self.client.post(
            f"/topics/{self.topic_id}/assessments/generate",
            json={"question_count": 2, "difficulty": "medium"},
            headers=self.headers_a,
        ).json()
        assessment_id = assessment_data["id"]
        q_ids = [q["id"] for q in assessment_data["questions"]]

        attempt_id = self.client.post(
            f"/assessments/{assessment_id}/attempts", headers=self.headers_a
        ).json()["id"]

        # User B cannot generate on User A's topic, view assessment, start attempt, list attempts, view/submit attempt, or delete
        self.assertEqual(
            self.client.post(
                f"/topics/{self.topic_id}/assessments/generate",
                json={"question_count": 2, "difficulty": "medium"},
                headers=self.headers_b,
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(f"/assessments/{assessment_id}", headers=self.headers_b).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(
                f"/topics/{self.topic_id}/assessments", headers=self.headers_b
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                f"/assessments/{assessment_id}/attempts", headers=self.headers_b
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(
                f"/assessments/{assessment_id}/attempts", headers=self.headers_b
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(
                f"/assessments/attempts/{attempt_id}", headers=self.headers_b
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                f"/assessments/attempts/{attempt_id}/submit",
                json={
                    "answers": [
                        {"question_id": q_ids[0], "selected_option_index": 0},
                        {"question_id": q_ids[1], "selected_option_index": 1},
                    ]
                },
                headers=self.headers_b,
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(
                f"/assessments/{assessment_id}", headers=self.headers_b
            ).status_code,
            403,
        )

        # Missing resources return 404
        self.assertEqual(
            self.client.get("/assessments/99999", headers=self.headers_a).status_code, 404
        )
        self.assertEqual(
            self.client.get("/assessments/attempts/99999", headers=self.headers_a).status_code,
            404,
        )

        # User A deletes assessment cleanly
        del_res = self.client.delete(f"/assessments/{assessment_id}", headers=self.headers_a)
        self.assertEqual(del_res.status_code, 204)
        self.assertEqual(
            self.client.get(f"/assessments/{assessment_id}", headers=self.headers_a).status_code,
            404,
        )

    def test_submitted_attempts_persist_with_database_storage(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_url = f"sqlite:///{Path(tmpdir) / 'assess_api.db'}"
            db_settings = Settings(
                storage_type="database",
                database_url=db_url,
                ai_provider="mock",
                strict_auth=True,
                jwt_secret_key="c" * 32,
            )
            db_app = create_app(db_settings)
            db_client = TestClient(db_app)
            try:
                db_client.post(
                    "/auth/register",
                    json={"email": "dbuser@example.com", "password": "Password123!"},
                )
                token = db_client.post(
                    "/auth/login",
                    json={"email": "dbuser@example.com", "password": "Password123!"},
                ).json()["access_token"]
                headers = {"Authorization": f"Bearer {token}"}

                j_id = db_client.post(
                    "/journeys", json={"title": "DB Track"}, headers=headers
                ).json()["id"]
                s_id = db_client.post(
                    "/sections",
                    json={"journey_id": j_id, "title": "Storage"},
                    headers=headers,
                ).json()["id"]
                t_id = db_client.post(
                    "/topics",
                    json={"section_id": s_id, "title": "WAL"},
                    headers=headers,
                ).json()["id"]

                provider = db_app.state.ai_service._provider
                assert isinstance(provider, MockAIProvider)
                provider.enqueue_response(_mock_quiz_json(count=2))

                assessment = db_client.post(
                    f"/topics/{t_id}/assessments/generate",
                    json={"question_count": 2, "difficulty": "medium"},
                    headers=headers,
                ).json()
                q_ids = [q["id"] for q in assessment["questions"]]
                attempt_id = db_client.post(
                    f"/assessments/{assessment['id']}/attempts", headers=headers
                ).json()["id"]

                submit_res = db_client.post(
                    f"/assessments/attempts/{attempt_id}/submit",
                    json={
                        "answers": [
                            {"question_id": q_ids[0], "selected_option_index": 0},
                            {"question_id": q_ids[1], "selected_option_index": 1},
                        ]
                    },
                    headers=headers,
                )
                self.assertEqual(submit_res.status_code, 200)
                self.assertEqual(submit_res.json()["score"], 2)

                # Re-fetch result to verify relational DB persistence
                check_res = db_client.get(
                    f"/assessments/attempts/{attempt_id}", headers=headers
                )
                self.assertEqual(check_res.status_code, 200)
                self.assertEqual(check_res.json()["status"], "completed")
                self.assertEqual(check_res.json()["score"], 2)
                self.assertEqual(len(check_res.json()["results"]), 2)
            finally:
                close_all_sessions()
                get_engine(db_url).dispose()

    def test_insufficient_topic_context_returns_422_without_persisting_and_recovers_with_notes(self) -> None:
        batman_topic = self.client.post(
            "/topics",
            json={"section_id": self.section_id, "title": "Batman"},
            headers=self.headers_a,
        ).json()
        batman_topic_id = batman_topic["id"]

        self._enqueue_mock_ai(
            json.dumps(
                {
                    "status": "insufficient_context",
                    "message": "Topic 'Batman' conflicts with Concurrency Control and lacks study notes.",
                }
            )
        )

        fail_res = self.client.post(
            f"/topics/{batman_topic_id}/assessments/generate",
            json={"question_count": 2, "difficulty": "medium"},
            headers=self.headers_a,
        )
        self.assertEqual(fail_res.status_code, 422)
        payload = fail_res.json()
        self.assertEqual(payload["code"], "insufficient_topic_context")
        self.assertIn("study notes", payload["detail"].lower())

        # Verify nothing was persisted on insufficient-context rejection
        list_res = self.client.get(
            f"/topics/{batman_topic_id}/assessments",
            headers=self.headers_a,
        )
        self.assertEqual(list_res.status_code, 200)
        self.assertEqual(list_res.json(), [])

        # Adding topic study notes enables generating topic-focused questions
        self.client.post(
            "/notes",
            json={
                "topic_id": batman_topic_id,
                "content": "Bruce Wayne uses detective skills and Batcave forensics in Gotham City.",
            },
            headers=self.headers_a,
        )
        self._enqueue_mock_ai(
            json.dumps(
                {
                    "status": "ok",
                    "title": "Batman Detective Assessment",
                    "questions": [
                        {
                            "prompt": "What primary base supports Bruce Wayne's forensic investigations?",
                            "options": [
                                "The Batcave",
                                "Fortress of Solitude",
                                "Stark Tower",
                                "Hall of Justice",
                            ],
                            "correct_option_index": 0,
                            "explanation": "The Batcave houses Batman's crime computer and forensic lab.",
                            "tested_concept": "Batcave Forensics",
                            "difficulty": "medium",
                        }
                    ],
                }
            )
        )
        ok_res = self.client.post(
            f"/topics/{batman_topic_id}/assessments/generate",
            json={"question_count": 1, "difficulty": "medium"},
            headers=self.headers_a,
        )
        self.assertEqual(ok_res.status_code, 201)
        self.assertEqual(ok_res.json()["title"], "Batman Detective Assessment")
        self.assertEqual(ok_res.json()["total_questions"], 1)

    def test_assessment_library_enrichment_and_topic_cascade_cleanup(self) -> None:
        self._enqueue_mock_ai(
            _mock_quiz_json(count=2, difficulty="medium", title="MVCC Isolation Quiz")
        )
        gen_res = self.client.post(
            f"/topics/{self.topic_id}/assessments/generate",
            json={"question_count": 2, "difficulty": "medium"},
            headers=self.headers_a,
        )
        self.assertEqual(gen_res.status_code, 201)
        assessment = gen_res.json()

        # Start and submit an attempt
        att_res = self.client.post(
            f"/assessments/{assessment['id']}/attempts", headers=self.headers_a
        )
        self.assertEqual(att_res.status_code, 201)
        attempt_id = att_res.json()["id"]
        sub_res = self.client.post(
            f"/assessments/attempts/{attempt_id}/submit",
            json={
                "answers": [
                    {"question_id": q["id"], "selected_option_index": idx % 4}
                    for idx, q in enumerate(assessment["questions"])
                ]
            },
            headers=self.headers_a,
        )
        self.assertEqual(sub_res.status_code, 200)

        # Library returns topic, phase, journey, latest attempt, and recent attempts in one call
        lib_res = self.client.get("/assessments/library", headers=self.headers_a)
        self.assertEqual(lib_res.status_code, 200)
        lib = lib_res.json()
        self.assertEqual(len(lib["assessments"]), 1)
        entry = lib["assessments"][0]
        self.assertEqual(entry["topic_title"], "Isolation Levels")
        self.assertEqual(entry["section_title"], "Concurrency Control")
        self.assertEqual(entry["journey_title"], "PostgreSQL Internals")
        self.assertEqual(entry["completed_attempts_count"], 1)
        self.assertEqual(entry["latest_attempt"]["score"], 2)
        self.assertEqual(len(lib["recent_attempts"]), 1)

        # User B sees nothing
        lib_b = self.client.get("/assessments/library", headers=self.headers_b)
        self.assertEqual(lib_b.status_code, 200)
        self.assertEqual(lib_b.json(), {"assessments": [], "recent_attempts": []})

        # Deleting the topic cascades cleanly so no orphaned assessment remains
        del_res = self.client.delete(f"/topics/{self.topic_id}", headers=self.headers_a)
        self.assertEqual(del_res.status_code, 204)
        self.assertEqual(self.client.get("/assessments", headers=self.headers_a).json(), [])
        self.assertEqual(
            self.client.get("/assessments/library", headers=self.headers_a).json(),
            {"assessments": [], "recent_attempts": []},
        )


if __name__ == "__main__":
    unittest.main()
