"""End-to-end quality verification suite for Issue #107.

Exercises the complete structured roadmap workflow against a real SQLite DB:
1. Upload multi-page FlateDecode PDF -> inspect extracted structure
2. AI generation from uploaded document -> atomic persistence
3. Full journey retrieval -> verify phase/module/project/objective/requirement parity
4. Full journey/phase/item/objective/requirement editing, addition, deletion, reordering
5. Notes, assessments & attempt grading, granular progress calculations, and spaced-repetition
   revision generation/session/history preserved intact across reorders and edits
6. Strict per-user ownership isolation and validation guards
"""

from __future__ import annotations

import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from masar.config.settings import Settings
from masar.domain.models.revision import TARGET_TYPE_TOPIC
from masar.infrastructure.ai import MockAIProvider
from masar.presentation.api.app import create_app
from tests.test_pdf_roadmap_extraction import build_multipage_pdf


def _cleanup_sqlalchemy_sessions(app: Any) -> None:
    """Close open SQLAlchemy sessions and dispose engines for Windows TemporaryDirectory cleanup."""
    candidates: list[Any] = list(getattr(app.state, "services", ())) + [
        getattr(app.state, "user_service", None),
        getattr(app.state, "assessment_service", None),
        getattr(app.state, "revision_service", None),
        getattr(app.state, "revision_session_service", None),
        getattr(app.state, "revision_generation_service", None),
        getattr(app.state, "document_service", None),
        getattr(app.state, "profile_service", None),
        getattr(app.state, "journey_structure_service", None),
    ]
    for svc in candidates:
        if svc is None:
            continue
        for attr in ("_repository", "_repo", "_assessment_repository", "_revision_repo"):
            repo = getattr(svc, attr, None)
            sess = getattr(repo, "_session", None)
            if sess is not None:
                sess.close()
                sess.get_bind().dispose()


class TestEndToEndRoadmapWorkflow(unittest.TestCase):
    """Full end-to-end integration test covering PDF upload, generation, editing, and data integrity."""

    def _register_and_login(self, client: TestClient, email: str) -> dict[str, str]:
        reg = client.post(
            "/auth/register",
            json={"email": email, "password": "StrongPassword123!"},
        )
        self.assertIn(reg.status_code, (200, 201))
        login = client.post(
            "/auth/login",
            json={"email": email, "password": "StrongPassword123!"},
        )
        self.assertEqual(login.status_code, 200)
        return {"Authorization": f"Bearer {login.json()['access_token']}"}

    def test_complete_pdf_to_edited_journey_and_study_workflow(self) -> None:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            db_path = Path(tmp) / "masar_e2e.db"
            settings = Settings(
                storage_type="database",
                database_url=f"sqlite:///{db_path.as_posix()}",
                environment="testing",
                ai_provider="mock",
            )
            app = create_app(settings=settings)
            client = TestClient(app)

            try:
                alice_headers = self._register_and_login(client, "alice_e2e@example.com")
                bob_headers = self._register_and_login(client, "bob_e2e@example.com")

                # 1. Construct & upload a detailed 2-page FlateDecode roadmap PDF
                page1_lines: list[tuple[int, int, str]] = [
                    (50, 740, "Distributed Backend Engineering Roadmap"),
                    (50, 718, "Master layered FastAPI architecture, SQL tuning, and caching."),
                    (50, 696, "Estimated Duration: 8 weeks"),
                    (50, 678, "Weekly Study Schedule: 12 hrs/week"),
                    (50, 656, "Goals:"),
                    (60, 640, "- Build clean modular REST APIs"),
                    (60, 624, "- Apply production SQL & Redis patterns"),
                    (50, 602, "Expected Outcomes:"),
                    (60, 586, "- Ship a benchmarked service with full test coverage"),
                    (50, 564, "Target Skills: Python, FastAPI, PostgreSQL, Redis"),
                    (50, 534, "Phase 1: Core API Architecture (Weeks 1-4)"),
                    (50, 514, "Why It Matters: Clean layer boundaries isolate domain logic."),
                    (50, 494, "Learning Objectives:"),
                    (60, 478, "- Enforce inward dependencies across layers"),
                    (50, 458, "Recommended Priorities:"),
                    (60, 442, "- Prioritize domain invariants before ORM models"),
                    (50, 416, "Module 1: Clean Layer Boundaries"),
                    (60, 398, "Separate domain models, services, and FastAPI controllers."),
                    (60, 380, "- [ ] Define repository protocols cleanly"),
                    (60, 364, "- [ ] Map domain errors to HTTP statuses"),
                    (50, 338, "Project 1: Task Ledger API"),
                    (60, 320, "Project Description: Build an audited task ledger microservice."),
                    (60, 302, "Objectives:"),
                    (70, 286, "- Support atomic state transitions"),
                    (60, 268, "Requirements:"),
                    (70, 252, "- Expose versioned REST endpoints"),
                    (60, 234, "Deliverables:"),
                    (70, 218, "- Integration test suite and OpenAPI spec"),
                    (60, 200, "Technologies: Python, FastAPI, SQLAlchemy"),
                ]
                page2_lines: list[tuple[int, int, str]] = [
                    (50, 740, "Phase 2: Persistence & Caching (Weeks 5-8)"),
                    (50, 718, "Why It Matters: Query planning prevents latency spikes under load."),
                    (50, 694, "Module 2: SQLAlchemy 2.0 & Indexes"),
                    (60, 676, "Optimize relational schemas and eliminate N+1 queries."),
                    (60, 658, "- [ ] Design composite indexes safely"),
                    (60, 640, "- [ ] Profile eager loading with selectinload"),
                ]
                pdf_bytes = build_multipage_pdf([page1_lines, page2_lines])

                upload_resp = client.post(
                    "/documents/upload",
                    files={"file": ("backend_roadmap.pdf", pdf_bytes, "application/pdf")},
                    headers=alice_headers,
                )
                self.assertEqual(upload_resp.status_code, 201)
                doc_id: int = upload_resp.json()["id"]

                # Inspect extracted structured document directly
                struct_resp = client.get(f"/documents/{doc_id}/structure", headers=alice_headers)
                self.assertEqual(struct_resp.status_code, 200)
                extracted = struct_resp.json()
                self.assertEqual(extracted["page_count"], 2)
                self.assertGreaterEqual(len(extracted["phases"]), 2)
                self.assertIn("8 weeks", extracted.get("estimated_duration") or "")
                self.assertGreaterEqual(len(extracted["phases"][0]["topics"]), 1)
                self.assertGreaterEqual(len(extracted["phases"][0]["projects"]), 1)
                self.assertIn("Task Ledger", extracted["phases"][0]["projects"][0]["title"])

                # 2. Generate and persist structured journey from uploaded document via AI
                grounded_plan = {
                    "title": "Distributed Backend Engineering Roadmap",
                    "description": "Master layered FastAPI architecture, SQL tuning, and caching.",
                    "goals": [
                        "Build clean modular REST APIs",
                        "Apply production SQL & Redis patterns",
                    ],
                    "expected_outcomes": [
                        "Ship a benchmarked service with full test coverage"
                    ],
                    "estimated_duration": "8 weeks",
                    "weekly_study_schedule": "12 hrs/week",
                    "target_skills": ["Python", "FastAPI", "PostgreSQL", "Redis"],
                    "phases": [
                        {
                            "title": "Phase 1: Core API Architecture",
                            "order": 1,
                            "duration": "Weeks 1-4",
                            "why_it_matters": "Clean layer boundaries isolate domain logic.",
                            "learning_objectives": ["Enforce inward dependencies across layers"],
                            "recommended_priorities": [
                                "Prioritize domain invariants before ORM models"
                            ],
                            "items": [
                                {
                                    "title": "Clean Layer Boundaries",
                                    "item_type": "module",
                                    "order": 1,
                                    "description": "Separate domain models, services, and FastAPI controllers.",
                                    "objectives": [
                                        {"description": "Define repository protocols cleanly", "order": 1},
                                        {"description": "Map domain errors to HTTP statuses", "order": 2},
                                    ],
                                },
                                {
                                    "title": "Task Ledger API",
                                    "item_type": "project",
                                    "order": 2,
                                    "description": "Build an audited task ledger microservice.",
                                    "project_details": {
                                        "description": "Build an audited task ledger microservice.",
                                        "objectives": ["Support atomic state transitions"],
                                        "deliverables": ["Integration test suite and OpenAPI spec"],
                                        "technologies": ["Python", "FastAPI", "SQLAlchemy"],
                                    },
                                    "requirements": [
                                        {
                                            "description": "Expose versioned REST endpoints",
                                            "requirement_type": "requirement",
                                            "order": 1,
                                        },
                                        {
                                            "description": "Integration test suite and OpenAPI spec",
                                            "requirement_type": "deliverable",
                                            "order": 2,
                                        },
                                    ],
                                },
                            ],
                        },
                        {
                            "title": "Phase 2: Persistence & Caching",
                            "order": 2,
                            "duration": "Weeks 5-8",
                            "why_it_matters": "Query planning prevents latency spikes under load.",
                            "learning_objectives": ["Optimize query plans safely"],
                            "recommended_priorities": ["Measure before indexing"],
                            "items": [
                                {
                                    "title": "SQLAlchemy 2.0 & Indexes",
                                    "item_type": "module",
                                    "order": 1,
                                    "description": "Optimize relational schemas and eliminate N+1 queries.",
                                    "objectives": [
                                        {"description": "Design composite indexes safely", "order": 1},
                                        {"description": "Profile eager loading with selectinload", "order": 2},
                                    ],
                                }
                            ],
                        },
                    ],
                }
                provider: MockAIProvider = app.state.ai_service._provider
                provider.enqueue_response(json.dumps(grounded_plan))

                gen_resp = client.post(
                    f"/journeys/from-document/{doc_id}",
                    json={"extra_instructions": "Preserve exact document phases and projects."},
                    headers=alice_headers,
                )
                self.assertEqual(gen_resp.status_code, 201)
                journey_id: int = gen_resp.json()["id"]

                # 3. Verify GET /journeys/{id}/full structure fidelity
                full_resp = client.get(f"/journeys/{journey_id}/full", headers=alice_headers)
                self.assertEqual(full_resp.status_code, 200)
                full = full_resp.json()
                self.assertEqual(full["title"], "Distributed Backend Engineering Roadmap")
                self.assertEqual(full["estimated_duration"], "8 weeks")
                self.assertEqual(full["weekly_study_schedule"], "12 hrs/week")
                self.assertEqual(len(full["sections"]), 2)
                self.assertEqual(full["progress"]["total_subitems"], 6)
                self.assertEqual(full["progress"]["detailed_percentage"], 0.0)

                phase1 = full["sections"][0]
                phase2 = full["sections"][1]
                module1 = phase1["items"][0]
                project1 = phase1["items"][1]
                module2 = phase2["items"][0]

                # 4. Personalize / Edit & Reorder Journey, Phase, Items, Objectives, Requirements
                # 4a. Edit Journey metadata
                j_update = client.put(
                    f"/journeys/{journey_id}",
                    json={
                        "title": "Distributed Backend Engineering (Customized)",
                        "description": "Tailored roadmap for distributed Python services.",
                        "estimated_duration": "10 weeks",
                        "weekly_study_schedule": "15 hrs/week",
                        "goals": ["Ship clean REST APIs", "Zero-downtime DB migrations"],
                        "expected_outcomes": ["Production-ready service + load report"],
                        "target_skills": ["Python", "FastAPI", "PostgreSQL", "Redis", "Docker"],
                    },
                    headers=alice_headers,
                )
                self.assertEqual(j_update.status_code, 200)
                self.assertEqual(j_update.json()["estimated_duration"], "10 weeks")

                # Reject invalid journey edit (blank title)
                bad_edit = client.put(
                    f"/journeys/{journey_id}",
                    json={"title": "   ", "description": "Valid"},
                    headers=alice_headers,
                )
                self.assertEqual(bad_edit.status_code, 422)

                # 4b. Edit Phase 2 details & reorder Phase 2 ahead of Phase 1 (then swap back later after checking)
                self.assertEqual(
                    client.patch(
                        f"/sections/{phase2['id']}",
                        json={
                            "duration": "Weeks 5-10",
                            "why_it_matters": "Indexes and caching sustain low p99 latency.",
                            "learning_objectives": ["Eliminate sequential scans"],
                            "recommended_priorities": ["Verify EXPLAIN ANALYZE plans"],
                            "order": 1,
                        },
                        headers=alice_headers,
                    ).status_code,
                    200,
                )
                self.assertEqual(
                    client.patch(
                        f"/sections/{phase1['id']}",
                        json={"order": 2},
                        headers=alice_headers,
                    ).status_code,
                    200,
                )

                reordered_full = client.get(f"/journeys/{journey_id}/full", headers=alice_headers).json()
                self.assertEqual(reordered_full["sections"][0]["id"], phase2["id"])
                self.assertEqual(reordered_full["sections"][1]["id"], phase1["id"])

                # 4c. Edit Project metadata & swap order with Module 1 inside Phase 1
                self.assertEqual(
                    client.patch(
                        f"/topics/{project1['id']}",
                        json={
                            "title": "Audited Task Ledger Service",
                            "description": "Versioned REST microservice with idempotency keys.",
                            "order": 1,
                            "project_details": {
                                "description": "Versioned REST microservice with idempotency keys.",
                                "objectives": ["Enforce idempotent writes", "Emit audit events"],
                                "deliverables": ["Docker Compose stack", "OpenAPI docs"],
                                "technologies": ["Python", "FastAPI", "PostgreSQL", "Docker"],
                            },
                        },
                        headers=alice_headers,
                    ).status_code,
                    200,
                )
                self.assertEqual(
                    client.patch(
                        f"/topics/{module1['id']}",
                        json={"order": 2, "description": "Updated clean layer rules and DI wiring."},
                        headers=alice_headers,
                    ).status_code,
                    200,
                )

                # 4d. Add, edit, reorder, and delete learning objectives on Module 1
                obj_a_id: int = module1["objectives"][0]["id"]
                obj_b_id: int = module1["objectives"][1]["id"]
                added_obj_resp = client.post(
                    f"/topics/{module1['id']}/objectives",
                    json={"description": "Temporary objective to delete", "order": 3},
                    headers=alice_headers,
                )
                self.assertEqual(added_obj_resp.status_code, 201)
                temp_obj_id: int = added_obj_resp.json()["id"]
                self.assertEqual(
                    client.delete(f"/objectives/{temp_obj_id}", headers=alice_headers).status_code,
                    204,
                )
                self.assertEqual(
                    client.patch(
                        f"/objectives/{obj_b_id}",
                        json={"description": "Map domain exceptions centrally", "order": 1},
                        headers=alice_headers,
                    ).status_code,
                    200,
                )
                self.assertEqual(
                    client.patch(
                        f"/objectives/{obj_a_id}",
                        json={"order": 2},
                        headers=alice_headers,
                    ).status_code,
                    200,
                )

                # 4e. Add, edit, reorder, and delete a project requirement
                req1_id: int = project1["requirements"][0]["id"]
                added_req_resp = client.post(
                    f"/topics/{project1['id']}/requirements",
                    json={
                        "description": "Provide seeded sample fixtures",
                        "requirement_type": "deliverable",
                        "order": 3,
                    },
                    headers=alice_headers,
                )
                self.assertEqual(added_req_resp.status_code, 201)
                added_req_id: int = added_req_resp.json()["id"]
                self.assertEqual(
                    client.patch(
                        f"/requirements/{req1_id}",
                        json={"description": "Expose /v1 versioned REST endpoints"},
                        headers=alice_headers,
                    ).status_code,
                    200,
                )

                # Add a brand-new learning module to Phase 2 and then remove it to verify add/delete cleanly
                extra_mod_resp = client.post(
                    "/topics",
                    json={
                        "section_id": phase2["id"],
                        "title": "Temporary Cache Invalidation Spike",
                        "item_type": "module",
                        "order": 2,
                        "description": "Spike to test delete cleanup.",
                    },
                    headers=alice_headers,
                )
                self.assertEqual(extra_mod_resp.status_code, 201)
                self.assertEqual(
                    client.delete(f"/topics/{extra_mod_resp.json()['id']}", headers=alice_headers).status_code,
                    204,
                )

                # 5. Study workflow: Notes, Assessment Generation + Attempt Submission, Progress, Revision
                # 5a. Add Note on Module 1
                note_resp = client.post(
                    "/notes",
                    json={
                        "topic_id": module1["id"],
                        "content": "Keep domain exceptions independent of HTTP status codes.",
                    },
                    headers=alice_headers,
                )
                self.assertEqual(note_resp.status_code, 201)
                note_id: int = note_resp.json()["id"]

                # 5b. Complete 1 objective of Module 1 + 1 project requirement -> verify multi-level progress
                self.assertEqual(
                    client.patch(f"/objectives/{obj_b_id}/toggle", headers=alice_headers).status_code,
                    200,
                )
                self.assertEqual(
                    client.patch(f"/requirements/{added_req_id}/toggle", headers=alice_headers).status_code,
                    200,
                )
                # Total subitems now: module1 (2 objs) + project1 (3 reqs) + module2 (2 objs) = 7
                # Completed subitems: 2 -> 2/7 = 28.57%
                j_prog = client.get(f"/journeys/{journey_id}/progress", headers=alice_headers).json()
                self.assertEqual(j_prog["total_subitems"], 7)
                self.assertEqual(j_prog["completed_subitems"], 2)
                self.assertAlmostEqual(j_prog["detailed_percentage"], 28.57, places=1)

                m1_prog = client.get(f"/topics/{module1['id']}/progress", headers=alice_headers).json()
                self.assertEqual(m1_prog["total_items"], 2)
                self.assertEqual(m1_prog["completed_items"], 1)
                self.assertEqual(m1_prog["percentage"], 50.0)

                # 5c. Generate an assessment on Module 1, start an attempt, submit, and grade
                mcq_payload = {
                    "title": "Clean Layer Boundaries Quiz",
                    "questions": [
                        {
                            "prompt": "Which layer defines repository abstractions?",
                            "options": ["Application", "Infrastructure", "Presentation", "Database"],
                            "correct_option_index": 0,
                            "explanation": "Repository protocols belong to Application.",
                            "tested_concept": "Dependency inversion",
                            "difficulty": "medium",
                        },
                        {
                            "prompt": "Where should domain exceptions be mapped to HTTP codes?",
                            "options": ["Domain", "Presentation API handlers", "SQLAlchemy", "Env config"],
                            "correct_option_index": 1,
                            "explanation": "Centralized API exception handlers map domain errors cleanly.",
                            "tested_concept": "Error translation",
                            "difficulty": "medium",
                        },
                    ],
                }
                provider.enqueue_response(json.dumps(mcq_payload))
                assess_resp = client.post(
                    f"/topics/{module1['id']}/assessments/generate",
                    json={"question_count": 2, "difficulty": "medium"},
                    headers=alice_headers,
                )
                self.assertEqual(assess_resp.status_code, 201)
                assessment = assess_resp.json()
                assessment_id: int = assessment["id"]

                attempt_resp = client.post(
                    f"/assessments/{assessment_id}/attempts",
                    headers=alice_headers,
                )
                self.assertEqual(attempt_resp.status_code, 201)
                attempt_id: int = attempt_resp.json()["id"]

                submit_resp = client.post(
                    f"/assessments/attempts/{attempt_id}/submit",
                    json={
                        "answers": [
                            {"question_id": assessment["questions"][0]["id"], "selected_option_index": 0},
                            {"question_id": assessment["questions"][1]["id"], "selected_option_index": 1},
                        ]
                    },
                    headers=alice_headers,
                )
                self.assertEqual(submit_resp.status_code, 200)
                self.assertEqual(submit_resp.json()["percentage"], 100.0)
                self.assertTrue(submit_resp.json()["passed"])

                # 5d. Complete second objective of Module 1 -> module auto-completes + creates revision schedule
                self.assertEqual(
                    client.patch(f"/objectives/{obj_a_id}/complete", headers=alice_headers).status_code,
                    200,
                )
                m1_after = client.get(f"/topics/{module1['id']}", headers=alice_headers).json()
                self.assertTrue(m1_after["is_completed"])

                # Generate flashcards + complete a due revision session on Module 1
                flashcards_payload = {
                    "status": "ok",
                    "flashcards": [
                        {"front": "Where do repository interfaces live?", "back": "Application layer"},
                        {"front": "Who implements repository interfaces?", "back": "Infrastructure layer"},
                    ],
                }
                provider.enqueue_response(json.dumps(flashcards_payload))
                cards_resp = client.post(
                    f"/revision/targets/topic/{module1['id']}/flashcards/generate",
                    json={"flashcard_count": 2, "regenerate": False},
                    headers=alice_headers,
                )
                self.assertEqual(cards_resp.status_code, 200)
                cards = cards_resp.json()
                self.assertEqual(len(cards), 2)

                # Mark schedule due in repo so /revision/due returns Module 1 naturally
                rev_repo = app.state.revision_service._revision_repo
                alice_id = client.get("/auth/me", headers=alice_headers).json()["id"]
                schedule = rev_repo.get_schedule_for_target(alice_id, TARGET_TYPE_TOPIC, module1["id"])
                self.assertIsNotNone(schedule)
                assert schedule is not None
                schedule.next_review_at = datetime.now(timezone.utc) - timedelta(hours=1)
                rev_repo.update_schedule(schedule)

                due_resp = client.get("/revision/due", headers=alice_headers)
                self.assertEqual(due_resp.status_code, 200)
                self.assertTrue(any(d["target_id"] == module1["id"] for d in due_resp.json()))

                session_resp = client.post(
                    f"/revision/targets/topic/{module1['id']}/sessions",
                    headers=alice_headers,
                )
                self.assertEqual(session_resp.status_code, 201)
                session_id: int = session_resp.json()["id"]

                rate_resp = client.post(
                    f"/revision/sessions/{session_id}/flashcards/rate",
                    json={"ratings": [{"flashcard_id": cards[0]["id"], "outcome": "good"}]},
                    headers=alice_headers,
                )
                self.assertEqual(rate_resp.status_code, 200)

                complete_rev = client.post(
                    f"/revision/sessions/{session_id}/complete",
                    json={"outcome": "good"},
                    headers=alice_headers,
                )
                self.assertEqual(complete_rev.status_code, 200)

                # 6. Reorder Phases & Items AGAIN and verify ALL study artifacts stay intact
                self.assertEqual(
                    client.patch(f"/sections/{phase1['id']}", json={"order": 1}, headers=alice_headers).status_code,
                    200,
                )
                self.assertEqual(
                    client.patch(f"/sections/{phase2['id']}", json={"order": 2}, headers=alice_headers).status_code,
                    200,
                )
                self.assertEqual(
                    client.patch(f"/topics/{module1['id']}", json={"order": 1}, headers=alice_headers).status_code,
                    200,
                )
                self.assertEqual(
                    client.patch(f"/topics/{project1['id']}", json={"order": 2}, headers=alice_headers).status_code,
                    200,
                )

                final_full = client.get(f"/journeys/{journey_id}/full", headers=alice_headers).json()
                self.assertEqual(final_full["title"], "Distributed Backend Engineering (Customized)")
                self.assertEqual(final_full["sections"][0]["id"], phase1["id"])
                restored_m1 = final_full["sections"][0]["items"][0]
                self.assertEqual(restored_m1["id"], module1["id"])
                self.assertTrue(restored_m1["is_completed"])
                self.assertEqual(len(restored_m1["notes"]), 1)
                self.assertEqual(restored_m1["notes"][0]["id"], note_id)
                self.assertEqual(restored_m1["objectives"][0]["description"], "Map domain exceptions centrally")
                self.assertTrue(all(o["is_completed"] for o in restored_m1["objectives"]))

                # Verify assessments, attempts, and revision history remain intact after reorder
                attempts_after = client.get(
                    f"/assessments/{assessment_id}/attempts", headers=alice_headers
                ).json()
                self.assertEqual(len(attempts_after), 1)
                self.assertEqual(attempts_after[0]["percentage"], 100.0)

                history_after = client.get(
                    f"/revision/targets/topic/{module1['id']}/history",
                    headers=alice_headers,
                ).json()
                self.assertEqual(len(history_after), 1)
                self.assertEqual(history_after[0]["outcome"], "good")

                # 7. Ownership enforcement: Bob must be denied access across every route
                for method, path, body in [
                    ("GET", f"/journeys/{journey_id}/full", None),
                    ("PUT", f"/journeys/{journey_id}", {"title": "Hijacked", "description": "No"}),
                    ("PATCH", f"/sections/{phase1['id']}", {"title": "Hijacked"}),
                    ("PATCH", f"/topics/{module1['id']}", {"title": "Hijacked"}),
                    ("PATCH", f"/objectives/{obj_a_id}/toggle", None),
                    ("PATCH", f"/requirements/{req1_id}/toggle", None),
                    ("GET", f"/topics/{module1['id']}/assessments", None),
                    ("GET", f"/revision/targets/topic/{module1['id']}/history", None),
                ]:
                    res = client.request(method, path, json=body, headers=bob_headers)
                    self.assertIn(res.status_code, (403, 404), f"Expected ownership block on {method} {path}")
            finally:
                _cleanup_sqlalchemy_sessions(app)
