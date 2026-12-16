"""Integration tests for Learning Profile REST API endpoints."""

import io
import json
import tempfile
import unittest
from pathlib import Path
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import inspect
from sqlalchemy.engine import create_engine

from masar.config.settings import Settings
from masar.presentation.api.app import create_app


class TestProfileAPI(unittest.TestCase):
    """Integration test suite for /profile endpoints."""

    def setUp(self) -> None:
        self.settings = Settings(
            storage_type="in_memory",
            ai_provider="mock",
            strict_auth=True,
            jwt_secret_key="a" * 32,
        )
        self.app = create_app(self.settings)
        self.client = TestClient(self.app)

        # Register User A
        self.client.post(
            "/auth/register",
            json={"email": "alice@example.com", "password": "Password123!"},
        )
        login_a = self.client.post(
            "/auth/login",
            json={"email": "alice@example.com", "password": "Password123!"},
        )
        self.token_a = login_a.json()["access_token"]
        self.headers_a = {"Authorization": f"Bearer {self.token_a}"}

        # Register User B
        self.client.post(
            "/auth/register",
            json={"email": "bob@example.com", "password": "Password123!"},
        )
        login_b = self.client.post(
            "/auth/login",
            json={"email": "bob@example.com", "password": "Password123!"},
        )
        self.token_b = login_b.json()["access_token"]
        self.headers_b = {"Authorization": f"Bearer {self.token_b}"}

    def test_get_profile_initial_state(self) -> None:
        res = self.client.get("/profile", headers=self.headers_a)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["bio"], "")
        self.assertEqual(data["total_items"], 0)
        self.assertEqual(data["confirmed_items"], [])
        self.assertEqual(data["inferred_items"], [])

    def test_update_bio(self) -> None:
        res = self.client.put(
            "/profile/bio",
            json={"bio": "Full stack engineer passionate about systems architecture."},
            headers=self.headers_a,
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["bio"], "Full stack engineer passionate about systems architecture.")

    def test_add_and_update_profile_item(self) -> None:
        # Add item
        add_res = self.client.post(
            "/profile/items",
            json={
                "name": "TypeScript",
                "category": "language",
                "level": "intermediate",
                "is_confirmed": True,
            },
            headers=self.headers_a,
        )
        self.assertEqual(add_res.status_code, 201)
        item = add_res.json()
        self.assertEqual(item["name"], "TypeScript")
        self.assertTrue(item["is_confirmed"])
        item_id = item["id"]

        # Update item
        update_res = self.client.put(
            f"/profile/items/{item_id}",
            json={"level": "advanced"},
            headers=self.headers_a,
        )
        self.assertEqual(update_res.status_code, 200)
        self.assertEqual(update_res.json()["level"], "advanced")

        # Confirm User B cannot update User A's item
        forbidden_res = self.client.put(
            f"/profile/items/{item_id}",
            json={"level": "beginner"},
            headers=self.headers_b,
        )
        self.assertEqual(forbidden_res.status_code, 403)

    def test_add_and_update_structured_project_api(self) -> None:
        add_res = self.client.post(
            "/profile/items",
            json={
                "name": "Realtime Chat Service",
                "category": "project",
                "level": "intermediate",
                "description": "WebSocket messaging server with Redis Pub/Sub.",
                "duration": "3 weeks",
                "tools_used": ["Python", "FastAPI", "Redis"],
                "is_confirmed": True,
            },
            headers=self.headers_a,
        )
        self.assertEqual(add_res.status_code, 201)
        data = add_res.json()
        self.assertEqual(data["duration"], "3 weeks")
        self.assertEqual(data["description"], "WebSocket messaging server with Redis Pub/Sub.")
        self.assertEqual(data["tools_used"], ["Python", "FastAPI", "Redis"])

        put_res = self.client.put(
            f"/profile/items/{data['id']}",
            json={"duration": "5 weeks", "tools_used": ["Python", "Redis"]},
            headers=self.headers_a,
        )
        self.assertEqual(put_res.status_code, 200)
        self.assertEqual(put_res.json()["duration"], "5 weeks")
        self.assertEqual(put_res.json()["tools_used"], ["Python", "Redis"])

    def test_confirm_item(self) -> None:
        # Add unconfirmed item
        add_res = self.client.post(
            "/profile/items",
            json={
                "name": "GraphQL",
                "category": "technology",
                "level": "beginner",
                "is_confirmed": False,
            },
            headers=self.headers_a,
        )
        item_id = add_res.json()["id"]

        # User B trying to confirm fails
        forbidden_res = self.client.post(
            f"/profile/items/{item_id}/confirm",
            headers=self.headers_b,
        )
        self.assertEqual(forbidden_res.status_code, 403)

        # User A confirms
        confirm_res = self.client.post(
            f"/profile/items/{item_id}/confirm",
            headers=self.headers_a,
        )
        self.assertEqual(confirm_res.status_code, 200)
        self.assertTrue(confirm_res.json()["is_confirmed"])

    def test_delete_item(self) -> None:
        add_res = self.client.post(
            "/profile/items",
            json={"name": "Ruby", "category": "language", "is_confirmed": True},
            headers=self.headers_a,
        )
        item_id = add_res.json()["id"]

        # User B delete fails
        forbidden_res = self.client.delete(f"/profile/items/{item_id}", headers=self.headers_b)
        self.assertEqual(forbidden_res.status_code, 403)

        # User A delete succeeds
        del_res = self.client.delete(f"/profile/items/{item_id}", headers=self.headers_a)
        self.assertEqual(del_res.status_code, 204)

        # Verify gone
        profile_res = self.client.get("/profile", headers=self.headers_a)
        self.assertEqual(profile_res.json()["total_items"], 0)

    def test_extract_profile_from_document(self) -> None:
        # Enqueue response for mock AI
        self.app.state.ai_service._provider.enqueue_response(
            '{"items": [{"name": "FastAPI", "category": "technology", "level": "intermediate"}]}'
        )

        # Upload doc as User A
        content = b"# Resume\nSkilled in Python, FastAPI, and Cloud Architecture."
        files = {
            "file": ("resume.md", io.BytesIO(content), "text/markdown"),
        }
        up_res = self.client.post("/documents/upload", files=files, headers=self.headers_a)
        self.assertEqual(up_res.status_code, 201)
        doc_id = up_res.json()["id"]

        # User B cannot extract from User A's document
        forbidden_res = self.client.post(
            f"/profile/extract/document/{doc_id}",
            headers=self.headers_b,
        )
        self.assertEqual(forbidden_res.status_code, 403)

        # User A extracts successfully
        extract_res = self.client.post(
            f"/profile/extract/document/{doc_id}",
            headers=self.headers_a,
        )
        self.assertEqual(extract_res.status_code, 200)
        data = extract_res.json()
        self.assertEqual(data["source_type"], "document")
        self.assertEqual(data["source_id"], doc_id)
        self.assertGreater(len(data["extracted_items"]), 0)
        for item in data["extracted_items"]:
            self.assertFalse(item["is_confirmed"])
        self.assertEqual(data["skipped_duplicates"], [])
        self.assertEqual(data["ignored_unknown"], [])

    def test_duplicate_item_returns_409_and_extraction_reports_skipped(self) -> None:
        first_res = self.client.post(
            "/profile/items",
            json={"name": "Next.js", "category": "technology", "is_confirmed": True},
            headers=self.headers_a,
        )
        self.assertEqual(first_res.status_code, 201)

        dup_res = self.client.post(
            "/profile/items",
            json={"name": "NextJS", "category": "technology", "is_confirmed": True},
            headers=self.headers_a,
        )
        self.assertEqual(dup_res.status_code, 409)

        content = b"Built apps using Next.js and Kubernetes."
        up_res = self.client.post(
            "/documents/upload",
            files={"file": ("skills.md", io.BytesIO(content), "text/markdown")},
            headers=self.headers_a,
        )
        self.assertEqual(up_res.status_code, 201)
        doc_id = up_res.json()["id"]

        self.app.state.ai_service._provider.enqueue_response(
            '{"items": ['
            '{"name": "Next.js", "category": "technology", "level": "advanced"},'
            '{"name": "Kubernetes", "category": "technology", "level": "intermediate"}'
            '], "ignored_unknown": ["ZorgLang99"]}'
        )

        extract_res = self.client.post(
            f"/profile/extract/document/{doc_id}",
            headers=self.headers_a,
        )
        self.assertEqual(extract_res.status_code, 200)
        payload = extract_res.json()
        extracted_names = [item["name"] for item in payload["extracted_items"]]
        self.assertEqual(extracted_names, ["Kubernetes"])
        self.assertEqual(payload["skipped_duplicates"], ["Next.js"])
        self.assertEqual(payload["ignored_unknown"], ["ZorgLang99"])

        # Document listing reflects extracted status and item count
        docs_after = self.client.get("/documents", headers=self.headers_a).json()
        self.assertEqual(len(docs_after), 1)
        self.assertEqual(docs_after[0]["extraction_status"], "extracted")
        self.assertEqual(docs_after[0]["extracted_item_count"], 1)

    def test_sqlite_alembic_011_and_education_experience_goal_api_persistence(self) -> None:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            db_path = Path(tmp) / "profile_011.db"
            db_url = f"sqlite:///{db_path.as_posix()}"

            cfg = Config("alembic.ini")
            cfg.set_main_option("sqlalchemy.url", db_url)
            command.upgrade(cfg, "head")
            engine = create_engine(db_url)
            try:
                cols = {c["name"] for c in inspect(engine).get_columns("profile_items")}
                self.assertTrue(
                    {
                        "organization",
                        "role",
                        "start_date",
                        "end_date",
                        "is_current",
                        "highlights_json",
                        "status",
                    }
                    <= cols
                )
                doc_cols = {c["name"] for c in inspect(engine).get_columns("documents")}
                self.assertTrue(
                    {
                        "extraction_status",
                        "extraction_error",
                        "last_extracted_at",
                        "extracted_item_count",
                    }
                    <= doc_cols
                )
            finally:
                engine.dispose()

            sql_app = create_app(
                Settings(
                    storage_type="database",
                    database_url=db_url,
                    strict_auth=True,
                    jwt_secret_key="b" * 32,
                    ai_provider="mock",
                )
            )
            sql_client = TestClient(sql_app)
            sql_client.post(
                "/auth/register",
                json={"email": "sqlprof@example.com", "password": "Password123!"},
            )
            token = sql_client.post(
                "/auth/login",
                json={"email": "sqlprof@example.com", "password": "Password123!"},
            ).json()["access_token"]
            hdrs = {"Authorization": f"Bearer {token}"}

            create_res = sql_client.post(
                "/profile/items",
                json={
                    "name": "B.Sc. Software Engineering",
                    "category": "education",
                    "organization": "Jordan University",
                    "role": "Bachelor Degree",
                    "start_date": "2022-09",
                    "is_current": True,
                    "highlights": ["Dean's Honor List", "Capstone: Distributed Tracker"],
                    "status": "in_progress",
                    "is_confirmed": True,
                },
                headers=hdrs,
            )
            self.assertEqual(create_res.status_code, 201)
            created = create_res.json()
            self.assertEqual(created["category"], "education")
            self.assertEqual(created["organization"], "Jordan University")
            self.assertTrue(created["is_current"])
            self.assertEqual(created["status"], "in_progress")
            self.assertEqual(
                created["highlights"],
                ["Dean's Honor List", "Capstone: Distributed Tracker"],
            )

            sql_client.get("/profile", headers=hdrs).json()
            fetched = sql_client.get("/profile", headers=hdrs).json()
            self.assertEqual(len(fetched["confirmed_items"]), 1)
            self.assertEqual(fetched["confirmed_items"][0]["role"], "Bachelor Degree")

            intel_res = sql_client.get("/profile/intelligence", headers=hdrs)
            self.assertEqual(intel_res.status_code, 200)
            intel_data = intel_res.json()
            self.assertEqual(intel_data["completeness"]["total_sections"], 6)
            self.assertGreaterEqual(len(intel_data["activities"]), 1)
            self.assertEqual(intel_data["activities"][0]["event_type"], "item_added")

    def test_legacy_json_profile_data_loads_without_new_columns(self) -> None:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            json_path = Path(tmp) / "legacy_masar.json"
            json_path.write_text(
                json.dumps(
                    {
                        "users": [
                            {
                                "id": 1,
                                "email": "legacy@example.com",
                                "hashed_password": "pbkdf2$100000$abcd$ef01",
                                "is_active": True,
                            }
                        ],
                        "profile_items": [
                            {
                                "id": 1,
                                "user_id": 1,
                                "category": "experience",
                                "name": "Junior Intern",
                                "duration": "3 months",
                                "tools_used": ["SQL"],
                                "is_confirmed": True,
                                "source_type": "manual",
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )
            from masar.infrastructure.repositories.json.profile_repository import (
                JsonProfileRepository,
            )

            repo = JsonProfileRepository(json_path)
            profile = repo.get_profile(1)
            self.assertEqual(len(profile.items), 1)
            self.assertIsNone(profile.items[0].organization)
            self.assertFalse(profile.items[0].is_current)
            self.assertEqual(profile.items[0].highlights, [])


if __name__ == "__main__":
    unittest.main()
