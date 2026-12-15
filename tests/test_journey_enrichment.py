"""Comprehensive tests for Issue #99: Enriched Learning Journey domain, persistence, and API."""

import json
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from masar.config.settings import Settings
from masar.domain.exceptions import FieldLengthError, ValidationError
from masar.domain.models import Journey, ProjectDetails, Section, Topic
from masar.infrastructure.database.session import Base
from masar.infrastructure.repositories.database import (
    SqlJourneyRepository,
    SqlSectionRepository,
    SqlTopicRepository,
)
from masar.infrastructure.repositories.in_memory import (
    InMemoryJourneyRepository,
    InMemorySectionRepository,
    InMemoryTopicRepository,
)
from masar.infrastructure.repositories.json import (
    JsonJourneyRepository,
    JsonSectionRepository,
    JsonTopicRepository,
)
from masar.infrastructure.storage.json_storage import JsonStorage
from masar.presentation.api.app import create_app


class TestEnrichedDomainModels(unittest.TestCase):
    """Domain validation, defaults, and backward compatibility checks."""

    def test_journey_enriched_fields_and_normalization(self) -> None:
        journey = Journey(
            title=" Backend Track ",
            description=" Master clean architecture ",
            goals=[" Build REST APIs ", " Write strict tests "],
            expected_outcomes=["Deploy FastAPI service"],
            estimated_duration=" 8 weeks ",
            weekly_study_schedule=" 6 hrs/week ",
            target_skills=[" Python ", " SQLAlchemy ", "Pytest"],
        )
        self.assertEqual(journey.title, "Backend Track")
        self.assertEqual(journey.goals, ["Build REST APIs", "Write strict tests"])
        self.assertEqual(journey.expected_outcomes, ["Deploy FastAPI service"])
        self.assertEqual(journey.estimated_duration, "8 weeks")
        self.assertEqual(journey.weekly_study_schedule, "6 hrs/week")
        self.assertEqual(journey.target_skills, ["Python", "SQLAlchemy", "Pytest"])

    def test_journey_filters_blank_and_duplicate_goal_items(self) -> None:
        journey = Journey(
            title="Backend",
            goals=["Valid Goal", "   ", "valid goal", "Second Goal"],
        )
        self.assertEqual(journey.goals, ["Valid Goal", "Second Goal"])

    def test_journey_rejects_excessive_duration_length(self) -> None:
        with self.assertRaises(FieldLengthError):
            Journey(title="Backend", estimated_duration="x" * 151)

    def test_section_enriched_fields_and_negative_order_rejection(self) -> None:
        section = Section(
            journey_id=1,
            title=" Phase 1: Foundations ",
            order=1,
            duration=" Weeks 1-2 ",
            why_it_matters=" Establishes clean boundaries early ",
            learning_objectives=["Model entities", "Avoid circular imports"],
            recommended_priorities=["Domain first", "Write unit tests"],
        )
        self.assertEqual(section.order, 1)
        self.assertEqual(section.duration, "Weeks 1-2")
        self.assertEqual(section.why_it_matters, "Establishes clean boundaries early")
        self.assertEqual(section.learning_objectives, ["Model entities", "Avoid circular imports"])
        self.assertEqual(section.recommended_priorities, ["Domain first", "Write unit tests"])

        with self.assertRaises(ValidationError):
            Section(journey_id=1, title="Invalid", order=-1)

    def test_topic_module_and_project_details_rules(self) -> None:
        module = Topic(
            section_id=1,
            title="Domain Entities",
            item_type="MODULE",
            order=2,
            description=" Pure Python dataclasses ",
        )
        self.assertEqual(module.item_type, "module")
        self.assertTrue(module.is_module)
        self.assertFalse(module.is_project)
        self.assertEqual(module.order, 2)
        self.assertIsNone(module.project_details)

        project_default = Topic(
            section_id=1,
            title="Capstone Service",
            item_type="project",
            order=3,
        )
        self.assertTrue(project_default.is_project)
        self.assertIsNotNone(project_default.project_details)

        project_full = Topic(
            section_id=1,
            title="CLI Task Runner",
            item_type="project",
            order=4,
            description="End-to-end CLI tool",
            project_details=ProjectDetails(
                description=" Build and package CLI ",
                objectives=[" Parse args ", " Persist JSON "],
                deliverables=[" GitHub repo ", " README "],
                technologies=[" Python ", " Click "],
            ),
        )
        assert project_full.project_details is not None
        self.assertEqual(project_full.project_details.technologies, ["Python", "Click"])

        # Project details forbidden on non-project items
        with self.assertRaises(ValidationError):
            Topic(
                section_id=1,
                title="Invalid Topic",
                item_type="topic",
                project_details=ProjectDetails(description="Should fail"),
            )

        # Invalid item_type rejected
        with self.assertRaises(ValidationError):
            Topic(section_id=1, title="Invalid Type", item_type="exam")

        # Switching project -> module clears project_details automatically
        project_full.update(item_type="module")
        self.assertEqual(project_full.item_type, "module")
        self.assertIsNone(project_full.project_details)


class TestEnrichedRepositoriesAndOrdering(unittest.TestCase):
    """Verify multi-adapter persistence and ordering across InMemory, JSON, and SQLite."""

    def test_in_memory_ordering_by_order_then_id(self) -> None:
        journey_repo = InMemoryJourneyRepository()
        section_repo = InMemorySectionRepository()
        topic_repo = InMemoryTopicRepository()

        journey = journey_repo.add(Journey(title="Track", target_skills=["Python"]))
        assert journey.id is not None

        s_late = section_repo.add(Section(journey_id=journey.id, title="Second", order=2))
        s_early = section_repo.add(Section(journey_id=journey.id, title="First", order=1))
        sections = section_repo.get_by_journey_id(journey.id)
        self.assertEqual([s.title for s in sections], ["First", "Second"])
        assert s_early.id is not None and s_late.id is not None

        topic_repo.add(Topic(section_id=s_early.id, title="Capstone", item_type="project", order=3))
        topic_repo.add(Topic(section_id=s_early.id, title="Module A", item_type="module", order=1))
        topic_repo.add(Topic(section_id=s_early.id, title="Module B", item_type="module", order=1))
        topics = topic_repo.get_by_section_id(s_early.id)
        self.assertEqual([t.title for t in topics], ["Module A", "Module B", "Capstone"])

    def test_json_persistence_and_legacy_backward_compatibility(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            file_path = Path(tmp) / "masar_data.json"
            # Legacy payload missing all new Issue #99 fields
            legacy_payload = {
                "journeys": [
                    {
                        "id": 1,
                        "user_id": None,
                        "title": "Legacy Journey",
                        "description": "Old format",
                        "created_at": "2026-01-01T00:00:00+00:00",
                    }
                ],
                "sections": [
                    {
                        "id": 10,
                        "journey_id": 1,
                        "title": "Legacy Section",
                        "created_at": "2026-01-01T00:00:00+00:00",
                    }
                ],
                "topics": [
                    {
                        "id": 100,
                        "section_id": 10,
                        "title": "Legacy Topic",
                        "is_completed": False,
                        "created_at": "2026-01-01T00:00:00+00:00",
                    }
                ],
                "notes": [],
            }
            file_path.write_text(json.dumps(legacy_payload), encoding="utf-8")

            storage = JsonStorage(file_path=file_path)
            j_repo = JsonJourneyRepository(storage)
            s_repo = JsonSectionRepository(storage)
            t_repo = JsonTopicRepository(storage)

            legacy_j = j_repo.get_by_id(1)
            assert legacy_j is not None
            self.assertEqual(legacy_j.goals, [])
            self.assertEqual(legacy_j.estimated_duration, "")

            legacy_t = t_repo.get_by_id(100)
            assert legacy_t is not None
            self.assertEqual(legacy_t.item_type, "topic")
            self.assertEqual(legacy_t.order, 0)
            self.assertIsNone(legacy_t.project_details)

            # Now write enriched entities and reload via a fresh JsonStorage
            enriched_j = j_repo.add(
                Journey(
                    title="Enriched Track",
                    goals=["Goal 1"],
                    expected_outcomes=["Outcome 1"],
                    estimated_duration="6 weeks",
                    weekly_study_schedule="10h/week",
                    target_skills=["FastAPI"],
                )
            )
            assert enriched_j.id is not None
            sec = s_repo.add(
                Section(
                    journey_id=enriched_j.id,
                    title="Phase 1",
                    order=2,
                    duration="2 weeks",
                    why_it_matters="Core APIs",
                    learning_objectives=["Build endpoints"],
                    recommended_priorities=["Start with schemas"],
                )
            )
            assert sec.id is not None
            proj = t_repo.add(
                Topic(
                    section_id=sec.id,
                    title="Build API",
                    item_type="project",
                    order=1,
                    description="REST service",
                    project_details=ProjectDetails(
                        description="CRUD app",
                        objectives=["Auth"],
                        deliverables=["OpenAPI spec"],
                        technologies=["Python", "FastAPI"],
                    ),
                )
            )
            assert proj.id is not None

            reloaded_storage = JsonStorage(file_path=file_path)
            rj = JsonJourneyRepository(reloaded_storage).get_by_id(enriched_j.id)
            rs = JsonSectionRepository(reloaded_storage).get_by_id(sec.id)
            rt = JsonTopicRepository(reloaded_storage).get_by_id(proj.id)
            assert rj is not None and rs is not None and rt is not None
            self.assertEqual(rj.goals, ["Goal 1"])
            self.assertEqual(rj.weekly_study_schedule, "10h/week")
            self.assertEqual(rs.why_it_matters, "Core APIs")
            self.assertEqual(rs.learning_objectives, ["Build endpoints"])
            self.assertEqual(rt.item_type, "project")
            assert rt.project_details is not None
            self.assertEqual(rt.project_details.deliverables, ["OpenAPI spec"])

    def test_database_repository_roundtrip_and_ordering(self) -> None:
        engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(bind=engine)
        session = sessionmaker(bind=engine)()
        try:
            j_repo = SqlJourneyRepository(session)
            s_repo = SqlSectionRepository(session)
            t_repo = SqlTopicRepository(session)

            journey = j_repo.add(
                Journey(
                    title="Cloud Architecture",
                    goals=["Design resilient systems"],
                    expected_outcomes=["Production blueprint"],
                    estimated_duration="10 weeks",
                    weekly_study_schedule="8 hrs/week",
                    target_skills=["Docker", "Kubernetes"],
                )
            )
            assert journey.id is not None

            s2 = s_repo.add(Section(journey_id=journey.id, title="Phase 2", order=2, duration="Weeks 3-4"))
            s1 = s_repo.add(
                Section(
                    journey_id=journey.id,
                    title="Phase 1",
                    order=1,
                    duration="Weeks 1-2",
                    why_it_matters="Container basics",
                    learning_objectives=["Write Dockerfiles"],
                    recommended_priorities=["Multi-stage builds"],
                )
            )
            assert s1.id is not None and s2.id is not None

            ordered_sections = s_repo.get_by_journey_id(journey.id)
            self.assertEqual([s.title for s in ordered_sections], ["Phase 1", "Phase 2"])
            self.assertEqual(ordered_sections[0].learning_objectives, ["Write Dockerfiles"])

            t_proj = t_repo.add(
                Topic(
                    section_id=s1.id,
                    title="Containerize App",
                    item_type="project",
                    order=5,
                    description="Container project",
                    project_details=ProjectDetails(
                        description="Image + compose",
                        objectives=["Small image"],
                        deliverables=["Dockerfile"],
                        technologies=["Docker"],
                    ),
                )
            )
            t_mod = t_repo.add(
                Topic(
                    section_id=s1.id,
                    title="Image Layers",
                    item_type="module",
                    order=1,
                    description="Understand union filesystems",
                )
            )
            ordered_topics = t_repo.get_by_section_id(s1.id)
            self.assertEqual([t.title for t in ordered_topics], ["Image Layers", "Containerize App"])
            self.assertEqual(ordered_topics[0].item_type, "module")
            self.assertEqual(ordered_topics[1].item_type, "project")
            assert ordered_topics[1].project_details is not None
            self.assertEqual(ordered_topics[1].project_details.technologies, ["Docker"])
            assert t_proj.id is not None and t_mod.id is not None
        finally:
            session.close()
            engine.dispose()


class TestEnrichedJourneyAPI(unittest.TestCase):
    """REST API tests for enriched Journey, Section, and Topic endpoints."""

    def setUp(self) -> None:
        self.settings = Settings(storage_type="in_memory", environment="testing")
        self.app = create_app(settings=self.settings)
        self.client = TestClient(self.app)

    def test_create_and_update_enriched_journey_section_and_project(self) -> None:
        j_resp = self.client.post(
            "/journeys",
            json={
                "title": "System Design Roadmap",
                "description": "Structured backend architecture track",
                "goals": ["Master distributed caching", "Design queues"],
                "expected_outcomes": ["Complete 2 capstone services"],
                "estimated_duration": "6 weeks",
                "weekly_study_schedule": "5 hrs/week",
                "target_skills": ["Redis", "Kafka", "PostgreSQL"],
            },
        )
        self.assertEqual(j_resp.status_code, 201)
        journey = j_resp.json()
        self.assertEqual(journey["goals"], ["Master distributed caching", "Design queues"])
        self.assertEqual(journey["estimated_duration"], "6 weeks")
        journey_id = journey["id"]

        # Update journey metadata
        patch_j = self.client.patch(
            f"/journeys/{journey_id}",
            json={"estimated_duration": "8 weeks", "target_skills": ["Redis", "PostgreSQL"]},
        )
        self.assertEqual(patch_j.status_code, 200)
        self.assertEqual(patch_j.json()["estimated_duration"], "8 weeks")
        self.assertEqual(patch_j.json()["target_skills"], ["Redis", "PostgreSQL"])

        # Create out-of-order sections and confirm sorted list response
        s2_resp = self.client.post(
            "/sections",
            json={
                "journey_id": journey_id,
                "title": "Phase 2: Async Queues",
                "order": 2,
                "duration": "Weeks 4-6",
                "why_it_matters": "Decouples slow workloads",
                "learning_objectives": ["Handle retries and DLQs"],
                "recommended_priorities": ["Idempotency keys first"],
            },
        )
        s1_resp = self.client.post(
            "/sections",
            json={
                "journey_id": journey_id,
                "title": "Phase 1: Caching",
                "order": 1,
                "duration": "Weeks 1-3",
            },
        )
        self.assertEqual(s1_resp.status_code, 201)
        self.assertEqual(s2_resp.status_code, 201)
        sections = self.client.get(f"/journeys/{journey_id}/sections").json()
        self.assertEqual([s["title"] for s in sections], ["Phase 1: Caching", "Phase 2: Async Queues"])

        sec1_id = s1_resp.json()["id"]

        # Create module & project items out of order
        proj_resp = self.client.post(
            "/topics",
            json={
                "section_id": sec1_id,
                "title": "Rate Limiter Service",
                "item_type": "project",
                "order": 2,
                "description": "Sliding window limiter",
                "project_details": {
                    "description": "Build distributed rate limiter with Redis Lua scripts",
                    "objectives": ["Atomic token bucket"],
                    "deliverables": ["Benchmark report"],
                    "technologies": ["Python", "Redis"],
                },
            },
        )
        mod_resp = self.client.post(
            "/topics",
            json={
                "section_id": sec1_id,
                "title": "Cache Invalidation Strategies",
                "item_type": "module",
                "order": 1,
                "description": "Write-through vs cache-aside",
            },
        )
        self.assertEqual(proj_resp.status_code, 201)
        self.assertEqual(mod_resp.status_code, 201)
        topics = self.client.get(f"/sections/{sec1_id}/topics").json()
        self.assertEqual([t["title"] for t in topics], ["Cache Invalidation Strategies", "Rate Limiter Service"])
        self.assertEqual(topics[1]["project_details"]["technologies"], ["Python", "Redis"])

        # Reject invalid item_type or project_details attached to module
        bad_type = self.client.post(
            "/topics",
            json={"section_id": sec1_id, "title": "Bad", "item_type": "workshop"},
        )
        self.assertEqual(bad_type.status_code, 422)

        bad_proj_details = self.client.post(
            "/topics",
            json={
                "section_id": sec1_id,
                "title": "Module with project details",
                "item_type": "module",
                "project_details": {"description": "Not allowed"},
            },
        )
        self.assertEqual(bad_proj_details.status_code, 422)
