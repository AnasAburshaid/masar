"""Integration tests for Issue #103 (& #104): Journey persistence, full structure APIs, ownership, and progress integration."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect

from masar.config.settings import Settings
from masar.container import build_action_service
from masar.application.services.tool_registry import ServicesBundle
from masar.infrastructure.ai import MockAIProvider
from masar.presentation.api.app import create_app


class TestJourneyPersistenceAndFullAPIs(unittest.TestCase):
    """End-to-end integration tests across SQLite persistence, full APIs, ownership, and legacy compatibility."""

    def _register_and_login(self, client: TestClient, email: str) -> dict[str, str]:
        reg = client.post("/auth/register", json={"email": email, "password": "StrongPassword123!"})
        self.assertIn(reg.status_code, (200, 201))
        login = client.post("/auth/login", json={"email": email, "password": "StrongPassword123!"})
        self.assertEqual(login.status_code, 200)
        return {"Authorization": f"Bearer {login.json()['access_token']}"}

    def test_alembic_009_and_010_schema_inspection(self) -> None:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            db_path = Path(tmp) / "alembic_010.db"
            cfg = Config("alembic.ini")
            cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_path.as_posix()}")
            command.upgrade(cfg, "head")
            engine = create_engine(f"sqlite:///{db_path.as_posix()}")
            try:
                inspector = inspect(engine)
                tables = set(inspector.get_table_names())
                self.assertTrue({"learning_objectives", "project_requirements"} <= tables)
                journey_cols = {c["name"] for c in inspector.get_columns("journeys")}
                self.assertTrue(
                    {"goals_json", "expected_outcomes_json", "estimated_duration", "weekly_study_schedule", "target_skills_json"}
                    <= journey_cols
                )
                topic_cols = {c["name"] for c in inspector.get_columns("topics")}
                self.assertTrue({"item_type", "order_index", "description", "project_details_json"} <= topic_cols)
            finally:
                engine.dispose()

    def test_sqlite_full_lifecycle_plan_endpoints_and_progress(self) -> None:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            db_path = Path(tmp) / "masar_integration.db"
            db_url = f"sqlite:///{db_path.as_posix()}"

            settings = Settings(
                storage_type="database",
                database_url=db_url,
                environment="testing",
                ai_provider="mock",
            )
            app = create_app(settings=settings)
            client = TestClient(app)

            alice_headers = self._register_and_login(client, "alice_full@example.com")
            bob_headers = self._register_and_login(client, "bob_full@example.com")

            # 1. Persist complete structured plan via POST /journeys/from-plan
            plan_payload = {
                "title": "Systems Backend Roadmap",
                "description": "Production SQL + APIs roadmap",
                "goals": ["Design layered APIs", "Master SQL migrations"],
                "expected_outcomes": ["Deploy containerized service"],
                "estimated_duration": "6 weeks",
                "weekly_study_schedule": "10 hrs/week",
                "target_skills": ["Python", "SQLAlchemy", "PostgreSQL"],
                "phases": [
                    {
                        "title": "Phase 1: Core Data Layer",
                        "order": 1,
                        "duration": "Weeks 1-2",
                        "why_it_matters": "Decoupled repositories keep persistence swappable.",
                        "learning_objectives": ["Model entities cleanly"],
                        "recommended_priorities": ["Domain invariants first"],
                        "items": [
                            {
                                "title": "ORM & Migrations",
                                "item_type": "module",
                                "order": 1,
                                "description": "SQLAlchemy 2.0 + Alembic migrations",
                                "objectives": [
                                    {"description": "Configure mapped columns", "order": 1},
                                    {"description": "Author upgrade and downgrade scripts", "order": 2},
                                ],
                            },
                            {
                                "title": "Ledger Service Capstone",
                                "item_type": "project",
                                "order": 2,
                                "description": "Transactional accounting API",
                                "project_details": {
                                    "description": "Double-entry ledger service",
                                    "objectives": ["Atomic balance updates"],
                                    "deliverables": ["Alembic schema + integration tests"],
                                    "technologies": ["Python", "PostgreSQL"],
                                },
                                "requirements": [
                                    {"description": "Implement idempotent transfers", "requirement_type": "requirement", "order": 1},
                                    {"description": "Dockerfile and migration script", "requirement_type": "deliverable", "order": 2},
                                ],
                            },
                        ],
                    }
                ],
            }

            create_resp = client.post("/journeys/from-plan", json=plan_payload, headers=alice_headers)
            self.assertEqual(create_resp.status_code, 201)
            full_data = create_resp.json()
            journey_id = full_data["id"]

            self.assertEqual(full_data["goals"], ["Design layered APIs", "Master SQL migrations"])
            self.assertEqual(full_data["estimated_duration"], "6 weeks")
            self.assertEqual(full_data["weekly_study_schedule"], "10 hrs/week")
            self.assertEqual(full_data["target_skills"], ["Python", "SQLAlchemy", "PostgreSQL"])
            self.assertEqual(len(full_data["sections"]), 1)

            phase = full_data["sections"][0]
            self.assertEqual(phase["duration"], "Weeks 1-2")
            self.assertEqual(phase["modules_count"], 1)
            self.assertEqual(phase["projects_count"], 1)
            self.assertEqual(len(phase["items"]), 2)

            mod_item = phase["items"][0]
            proj_item = phase["items"][1]
            self.assertEqual(mod_item["item_type"], "module")
            self.assertEqual(len(mod_item["objectives"]), 2)
            self.assertEqual(proj_item["item_type"], "project")
            self.assertEqual(len(proj_item["requirements"]), 2)

            # 2. Retrieve full journey & section endpoints
            get_full = client.get(f"/journeys/{journey_id}/full", headers=alice_headers)
            self.assertEqual(get_full.status_code, 200)
            self.assertEqual(get_full.json()["progress"]["total_subitems"], 4)
            self.assertEqual(get_full.json()["progress"]["detailed_percentage"], 0.0)

            get_sec_full = client.get(f"/sections/{phase['id']}/full", headers=alice_headers)
            self.assertEqual(get_sec_full.status_code, 200)
            self.assertEqual(get_sec_full.json()["modules_count"], 1)

            # 3. Verify ownership isolation (Bob gets 403)
            self.assertEqual(
                client.get(f"/journeys/{journey_id}/full", headers=bob_headers).status_code, 403
            )
            self.assertEqual(
                client.get(f"/sections/{phase['id']}/full", headers=bob_headers).status_code, 403
            )
            self.assertEqual(
                client.patch(
                    f"/journeys/{journey_id}",
                    json={"estimated_duration": "Hacked"},
                    headers=bob_headers,
                ).status_code,
                403,
            )

            # 4. Toggle objective & project requirement and verify progress consistency across ALL endpoints
            obj1_id = mod_item["objectives"][0]["id"]
            req1_id = proj_item["requirements"][0]["id"]
            self.assertEqual(
                client.patch(f"/objectives/{obj1_id}/toggle", headers=alice_headers).status_code, 200
            )
            self.assertEqual(
                client.patch(f"/requirements/{req1_id}/complete", headers=alice_headers).status_code, 200
            )

            j_prog = client.get(f"/journeys/{journey_id}/progress", headers=alice_headers).json()
            s_prog = client.get(f"/sections/{phase['id']}/progress", headers=alice_headers).json()
            j_full_after = client.get(f"/journeys/{journey_id}/full", headers=alice_headers).json()
            m_prog = client.get(f"/topics/{mod_item['id']}/progress", headers=alice_headers).json()
            p_prog = client.get(f"/topics/{proj_item['id']}/progress", headers=alice_headers).json()

            self.assertEqual(m_prog["percentage"], 50.0)
            self.assertEqual(p_prog["percentage"], 50.0)
            self.assertEqual(j_prog["completed_subitems"], 2)
            self.assertEqual(j_prog["detailed_percentage"], 50.0)
            self.assertEqual(s_prog["detailed_percentage"], 50.0)
            self.assertEqual(j_full_after["progress"]["detailed_percentage"], 50.0)

            # 5. Preserve Notes, Assessments, and Revision compatibility on enriched items
            note_resp = client.post(
                "/notes",
                json={"topic_id": mod_item["id"], "content": "Always include downgrade() logic in Alembic migrations."},
                headers=alice_headers,
            )
            self.assertEqual(note_resp.status_code, 201)

            # Complete all remaining objectives of module -> triggers topic completion + revision schedule compatibility
            obj2_id = mod_item["objectives"][1]["id"]
            self.assertEqual(
                client.patch(f"/objectives/{obj2_id}/complete", headers=alice_headers).status_code, 200
            )
            j_full_notes = client.get(f"/journeys/{journey_id}/full", headers=alice_headers).json()
            self.assertEqual(len(j_full_notes["sections"][0]["items"][0]["notes"]), 1)
            self.assertTrue(j_full_notes["sections"][0]["items"][0]["is_completed"])

            # Verify existing assessments endpoint works on enriched module topics
            mock_mcq = {
                "title": "Alembic & Migrations Check",
                "questions": [
                    {
                        "prompt": f"Question {i} about Alembic migrations?",
                        "options": ["Option A", "Option B", "Option C", "Option D"],
                        "correct_option_index": 0,
                        "explanation": "Because downgrade keeps schema reversible.",
                        "tested_concept": "Schema reversibility",
                        "difficulty": "medium",
                    }
                    for i in range(1, 4)
                ],
            }
            app.state.ai_service._provider.enqueue_response(json.dumps(mock_mcq))
            assess_resp = client.post(
                f"/topics/{mod_item['id']}/assessments/generate",
                json={"question_count": 3, "difficulty": "medium"},
                headers=alice_headers,
            )
            self.assertEqual(assess_resp.status_code, 201)

            # Close live SQLAlchemy sessions/engine cleanly for Windows tempfile cleanup
            for svc in (
                app.state.services[0],
                getattr(app.state, "user_service", None),
                getattr(app.state, "assessment_service", None),
                getattr(app.state, "revision_service", None),
                getattr(app.state, "document_service", None),
                getattr(app.state, "profile_service", None),
            ):
                if svc is None:
                    continue
                for attr in ("_repository", "_repo", "_assessment_repository", "_revision_repo"):
                    repo = getattr(svc, attr, None)
                    sess = getattr(repo, "_session", None)
                    if sess is not None:
                        sess.close()
                        sess.get_bind().dispose()

    def test_generate_and_persist_from_document_and_rollback_safety(self) -> None:
        settings = Settings(storage_type="in_memory", environment="testing", ai_provider="mock")
        app = create_app(settings=settings)
        client = TestClient(app)

        md_doc = (
            b"# API Security Roadmap\n"
            b"Estimated Duration: 4 weeks\n\n"
            b"## Phase 1: AuthN & AuthZ (Weeks 1-4)\n"
            b"### Module 1: JWT Signing\n"
            b"Understand HMAC vs RSA signatures.\n"
            b"- [ ] Verify exp and sub claims\n"
        )
        doc_resp = client.post(
            "/documents/upload",
            files={"file": ("security_roadmap.md", md_doc, "text/markdown")},
        )
        self.assertEqual(doc_resp.status_code, 201)
        doc_id = doc_resp.json()["id"]

        mock_ai_plan = {
            "title": "API Security Roadmap",
            "estimated_duration": "4 weeks",
            "target_skills": ["JWT", "HMAC"],
            "phases": [
                {
                    "title": "Phase 1: AuthN & AuthZ",
                    "order": 1,
                    "duration": "Weeks 1-4",
                    "items": [
                        {
                            "title": "JWT Signing",
                            "item_type": "module",
                            "order": 1,
                            "description": "Understand HMAC vs RSA signatures.",
                            "objectives": [
                                {"description": "Verify exp and sub claims", "order": 1}
                            ],
                        }
                    ],
                }
            ],
        }
        provider: MockAIProvider = app.state.ai_service._provider
        provider.enqueue_response(json.dumps(mock_ai_plan))

        gen_resp = client.post(f"/journeys/from-document/{doc_id}", json={"extra_instructions": ""})
        self.assertEqual(gen_resp.status_code, 201)
        created = gen_resp.json()
        self.assertEqual(created["title"], "API Security Roadmap")
        self.assertEqual(created["sections"][0]["items"][0]["objectives"][0]["description"], "Verify exp and sub claims")

        # Verify rollback cleanup when creation fails midway
        provider.enqueue_response(json.dumps(mock_ai_plan))
        with patch.object(
            app.state.services[2], "create_topic", side_effect=RuntimeError("Simulated failure")
        ):
            with self.assertRaises(RuntimeError):
                client.post(f"/journeys/from-document/{doc_id}")

        # Only the 1st cleanly persisted journey should exist; 0 orphans from the failed call
        all_journeys = client.get("/journeys").json()
        self.assertEqual(len(all_journeys), 1)
        self.assertEqual(all_journeys[0]["id"], created["id"])

    def test_tool_registry_create_journey_persists_enriched_items(self) -> None:
        settings = Settings(storage_type="in_memory", environment="testing")
        app = create_app(settings=settings)
        client = TestClient(app)

        from masar.application.services.tool_registry import ToolRegistry
        from masar.container import (
            build_learning_objective_service,
            build_project_requirement_service,
        )

        services_tuple = app.state.services
        bundle = ServicesBundle(
            journey_service=services_tuple[0],
            section_service=services_tuple[1],
            topic_service=services_tuple[2],
            note_service=services_tuple[3],
            progress_service=services_tuple[4],
            learning_objective_service=build_learning_objective_service(
                services_tuple=services_tuple
            ),
            project_requirement_service=build_project_requirement_service(
                services_tuple=services_tuple
            ),
        )
        res = ToolRegistry().execute(
            "create_journey",
            services=bundle,
            user_id=1,
            parameters={
                "title": "Tool Created Enriched Track",
                "estimated_duration": "3 weeks",
                "target_skills": ["Python"],
                "sections": [
                    {
                        "title": "Week 1: Core",
                        "order": 1,
                        "duration": "Week 1",
                        "topics": [
                            {
                                "title": "Async Basics",
                                "item_type": "module",
                                "order": 1,
                                "objectives": ["Understand asyncio event loop"],
                            },
                            {
                                "title": "Webhook Relay",
                                "item_type": "project",
                                "order": 2,
                                "requirements": [
                                    {"description": "Retry on 5xx", "requirement_type": "requirement"}
                                ],
                            },
                        ],
                    }
                ],
            },
        )
        jid = res["journey"]["id"]
        full = client.get(f"/journeys/{jid}/full").json()
        self.assertEqual(full["estimated_duration"], "3 weeks")
        self.assertEqual(full["sections"][0]["items"][0]["objectives"][0]["description"], "Understand asyncio event loop")
        self.assertEqual(full["sections"][0]["items"][1]["requirements"][0]["description"], "Retry on 5xx")
