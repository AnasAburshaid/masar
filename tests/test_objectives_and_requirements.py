"""Comprehensive tests for Issue #100: Learning Objectives, Project Requirements, and Granular Progress."""

import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from masar.config.settings import Settings
from masar.container import (
    build_container,
    build_learning_objective_service,
    build_project_requirement_service,
)
from masar.domain.exceptions import EmptyFieldError, InvalidIdError, ValidationError
from masar.domain.models import (
    Journey,
    LearningObjective,
    ProjectRequirement,
    Section,
    Topic,
)
from masar.infrastructure.database.session import Base
from masar.infrastructure.repositories.database import (
    SqlJourneyRepository,
    SqlLearningObjectiveRepository,
    SqlProjectRequirementRepository,
    SqlSectionRepository,
    SqlTopicRepository,
)
from masar.infrastructure.repositories.json import (
    JsonJourneyRepository,
    JsonLearningObjectiveRepository,
    JsonProjectRequirementRepository,
    JsonSectionRepository,
    JsonTopicRepository,
)
from masar.infrastructure.storage.json_storage import JsonStorage
from masar.presentation.api.app import create_app


class TestObjectivesAndRequirementsDomain(unittest.TestCase):
    """Domain validation and completion methods for LearningObjective and ProjectRequirement."""

    def test_learning_objective_validation_and_toggling(self) -> None:
        obj = LearningObjective(topic_id=1, description=" Understand SOLID ", order=2)
        self.assertEqual(obj.description, "Understand SOLID")
        self.assertFalse(obj.is_completed)
        self.assertEqual(obj.order, 2)

        self.assertTrue(obj.toggle_completion())
        self.assertTrue(obj.is_completed)
        obj.mark_incomplete()
        self.assertFalse(obj.is_completed)
        obj.mark_completed()
        self.assertTrue(obj.is_completed)

        with self.assertRaises(InvalidIdError):
            LearningObjective(topic_id=0, description="Bad")
        with self.assertRaises(EmptyFieldError):
            LearningObjective(topic_id=1, description="   ")
        with self.assertRaises(ValidationError):
            LearningObjective(topic_id=1, description="Bad order", order=-1)

    def test_project_requirement_validation_and_types(self) -> None:
        req = ProjectRequirement(
            topic_id=5,
            description=" Implement JWT login ",
            requirement_type="REQUIREMENT",
            order=1,
        )
        self.assertEqual(req.requirement_type, "requirement")
        self.assertEqual(req.description, "Implement JWT login")

        deliverable = ProjectRequirement(
            topic_id=5,
            description=" Dockerfile and README ",
            requirement_type="Deliverable",
            order=2,
        )
        self.assertEqual(deliverable.requirement_type, "deliverable")

        with self.assertRaises(ValidationError):
            ProjectRequirement(
                topic_id=5,
                description="Invalid kind",
                requirement_type="homework",
            )


class TestObjectivesAndRequirementsPersistence(unittest.TestCase):
    """Verify multi-adapter persistence and ordering across JSON and SQLite repositories."""

    def test_json_repository_roundtrip_and_ordering(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            storage = JsonStorage(Path(tmp) / "data.json")
            j_repo = JsonJourneyRepository(storage)
            s_repo = JsonSectionRepository(storage)
            t_repo = JsonTopicRepository(storage)
            o_repo = JsonLearningObjectiveRepository(storage)
            r_repo = JsonProjectRequirementRepository(storage)

            journey = j_repo.add(Journey(title="Backend"))
            assert journey.id is not None
            section = s_repo.add(Section(journey_id=journey.id, title="Phase 1"))
            assert section.id is not None
            module = t_repo.add(Topic(section_id=section.id, title="Async IO", item_type="module"))
            project = t_repo.add(Topic(section_id=section.id, title="Worker Queue", item_type="project"))
            assert module.id is not None and project.id is not None

            o2 = o_repo.add(LearningObjective(topic_id=module.id, description="Event loops", order=2))
            o1 = o_repo.add(LearningObjective(topic_id=module.id, description="Coroutines", order=1))
            r2 = r_repo.add(
                ProjectRequirement(
                    topic_id=project.id,
                    description="Benchmark report",
                    requirement_type="deliverable",
                    order=2,
                )
            )
            r1 = r_repo.add(
                ProjectRequirement(
                    topic_id=project.id,
                    description="Retry mechanism",
                    requirement_type="requirement",
                    order=1,
                )
            )
            assert o1.id is not None and o2.id is not None and r1.id is not None and r2.id is not None

            reloaded = JsonStorage(Path(tmp) / "data.json")
            ro = JsonLearningObjectiveRepository(reloaded).get_by_topic_id(module.id)
            rr = JsonProjectRequirementRepository(reloaded).get_by_topic_id(project.id)
            self.assertEqual([x.description for x in ro], ["Coroutines", "Event loops"])
            self.assertEqual([x.description for x in rr], ["Retry mechanism", "Benchmark report"])
            self.assertEqual(rr[1].requirement_type, "deliverable")

    def test_sql_repository_roundtrip_and_ordering(self) -> None:
        engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(bind=engine)
        session = sessionmaker(bind=engine)()
        try:
            j_repo = SqlJourneyRepository(session)
            s_repo = SqlSectionRepository(session)
            t_repo = SqlTopicRepository(session)
            o_repo = SqlLearningObjectiveRepository(session)
            r_repo = SqlProjectRequirementRepository(session)

            journey = j_repo.add(Journey(title="SQL Track"))
            assert journey.id is not None
            section = s_repo.add(Section(journey_id=journey.id, title="Database"))
            assert section.id is not None
            module = t_repo.add(Topic(section_id=section.id, title="Indexing", item_type="module"))
            project = t_repo.add(Topic(section_id=section.id, title="Query Analyzer", item_type="project"))
            assert module.id is not None and project.id is not None

            o_repo.add(LearningObjective(topic_id=module.id, description="B-Tree indexes", order=2))
            o1 = o_repo.add(LearningObjective(topic_id=module.id, description="Composite keys", order=1))
            o1.mark_completed()
            o_repo.update(o1)

            r_repo.add(
                ProjectRequirement(
                    topic_id=project.id,
                    description="CLI report",
                    requirement_type="deliverable",
                    order=2,
                )
            )
            r1 = r_repo.add(
                ProjectRequirement(
                    topic_id=project.id,
                    description="Parse EXPLAIN plans",
                    requirement_type="requirement",
                    order=1,
                )
            )
            r1.mark_completed()
            r_repo.update(r1)

            fetched_objs = o_repo.get_by_topic_id(module.id)
            fetched_reqs = r_repo.get_by_topic_id(project.id)
            self.assertEqual([x.description for x in fetched_objs], ["Composite keys", "B-Tree indexes"])
            self.assertTrue(fetched_objs[0].is_completed)
            self.assertEqual([x.requirement_type for x in fetched_reqs], ["requirement", "deliverable"])
            self.assertTrue(fetched_reqs[0].is_completed)
        finally:
            session.close()
            engine.dispose()


class TestGranularProgressAndIsolationAPI(unittest.TestCase):
    """End-to-end API and service tests for objectives, requirements, progress, and isolation."""

    def setUp(self) -> None:
        self.settings = Settings(storage_type="in_memory", environment="testing")
        self.app = create_app(settings=self.settings)
        self.client = TestClient(self.app)

    def _auth_headers(self, email: str) -> dict[str, str]:
        self.client.post(
            "/auth/register",
            json={"email": email, "password": "StrongPassword123!"},
        )
        login = self.client.post(
            "/auth/login",
            json={"email": email, "password": "StrongPassword123!"},
        )
        token = login.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    def test_granular_progress_across_module_project_section_and_journey(self) -> None:
        # 1. Create Journey + 2 Sections + Module + Project + Legacy Topic
        j_id = self.client.post("/journeys", json={"title": "Systems Track"}).json()["id"]
        s1_id = self.client.post(
            "/sections", json={"journey_id": j_id, "title": "Phase 1: Core", "order": 1}
        ).json()["id"]
        s2_id = self.client.post(
            "/sections", json={"journey_id": j_id, "title": "Phase 2: Capstone", "order": 2}
        ).json()["id"]

        mod_id = self.client.post(
            "/topics",
            json={"section_id": s1_id, "title": "Memory Management", "item_type": "module", "order": 1},
        ).json()["id"]
        legacy_id = self.client.post(
            "/topics",
            json={"section_id": s1_id, "title": "Pointers Overview", "item_type": "topic", "order": 2},
        ).json()["id"]
        proj_id = self.client.post(
            "/topics",
            json={"section_id": s2_id, "title": "Custom Allocator", "item_type": "project", "order": 1},
        ).json()["id"]

        # 2. Add 2 LearningObjectives to Module
        obj1 = self.client.post(
            f"/topics/{mod_id}/objectives",
            json={"description": "Stack vs Heap", "order": 1},
        ).json()
        obj2 = self.client.post(
            f"/topics/{mod_id}/objectives",
            json={"description": "Arena allocation", "order": 2},
        ).json()

        # Cannot add project requirements to non-project module
        bad_req = self.client.post(
            f"/topics/{mod_id}/requirements",
            json={"description": "Should fail", "requirement_type": "requirement"},
        )
        self.assertEqual(bad_req.status_code, 422)

        # 3. Add 1 Requirement + 1 Deliverable to Project
        req1 = self.client.post(
            f"/topics/{proj_id}/requirements",
            json={"description": "Implement malloc/free", "requirement_type": "requirement", "order": 1},
        ).json()
        deliv1 = self.client.post(
            f"/topics/{proj_id}/requirements",
            json={"description": "Unit tests & benchmark", "requirement_type": "deliverable", "order": 2},
        ).json()

        # 4. Toggle objective 1 -> Module is 50%, not yet complete
        toggled_obj1 = self.client.patch(f"/objectives/{obj1['id']}/toggle").json()
        self.assertTrue(toggled_obj1["is_completed"])
        mod_prog = self.client.get(f"/topics/{mod_id}/progress").json()
        self.assertEqual(mod_prog["completed_items"], 1)
        self.assertEqual(mod_prog["total_items"], 2)
        self.assertEqual(mod_prog["percentage"], 50.0)
        self.assertFalse(mod_prog["is_complete"])
        self.assertTrue(mod_prog["uses_child_items"])

        # Complete Project Requirement & Deliverable -> Project completes, Module obj2 stays incomplete!
        self.client.patch(f"/requirements/{req1['id']}/complete")
        self.client.patch(f"/requirements/{deliv1['id']}/complete")
        proj_prog = self.client.get(f"/topics/{proj_id}/progress").json()
        self.assertEqual(proj_prog["percentage"], 100.0)
        self.assertTrue(proj_prog["is_complete"])

        # Assert isolation: obj2 on module is untouched
        obj2_after = self.client.get(f"/objectives/{obj2['id']}").json()
        self.assertFalse(obj2_after["is_completed"])

        # Complete legacy topic directly -> legacy unit completes, module obj2 still untouched
        self.client.patch(f"/topics/{legacy_id}/complete")
        self.assertFalse(self.client.get(f"/objectives/{obj2['id']}").json()["is_completed"])

        # Check Section 1 detailed progress:
        # module (1/2 objectives) + legacy topic (1/1 leaf) = 2/3 units => detailed_percentage 66.7
        s1_prog = self.client.get(f"/sections/{s1_id}/progress").json()
        self.assertEqual(s1_prog["detailed_percentage"], 66.7)
        self.assertEqual(s1_prog["completed_subitems"], 1)
        self.assertEqual(s1_prog["total_subitems"], 2)
        self.assertEqual(s1_prog["completed_topics"], 1)
        self.assertEqual(s1_prog["total_topics"], 2)
        self.assertFalse(s1_prog["is_complete"])

        # Check Journey progress:
        # s1 units: (1 + 1) / (2 + 1) plus s2 project: 2 / 2 = 4 / 5 => detailed_percentage 80.0
        j_prog = self.client.get(f"/journeys/{j_id}/progress").json()
        self.assertEqual(j_prog["detailed_percentage"], 80.0)
        self.assertEqual(j_prog["completed_projects"], 1)
        self.assertEqual(j_prog["total_projects"], 1)
        self.assertEqual(j_prog["total_modules"], 2)
        self.assertEqual(j_prog["completed_modules"], 1)
        self.assertFalse(j_prog["is_complete"])

        # Complete obj2 -> Module completes -> Journey reaches 100% and is_complete=True
        self.client.patch(f"/objectives/{obj2['id']}/complete")
        j_full = self.client.get(f"/journeys/{j_id}/progress").json()
        self.assertEqual(j_full["detailed_percentage"], 100.0)
        self.assertEqual(j_full["percentage"], 100.0)
        self.assertTrue(j_full["is_complete"])

        # Toggle obj2 back to incomplete -> Module & Journey become incomplete again
        self.client.patch(f"/objectives/{obj2['id']}/toggle")
        j_reverted = self.client.get(f"/journeys/{j_id}/progress").json()
        self.assertEqual(j_reverted["detailed_percentage"], 80.0)
        self.assertFalse(j_reverted["is_complete"])

    def test_ownership_isolation_across_users(self) -> None:
        alice_headers = self._auth_headers("alice_obj@example.com")
        bob_headers = self._auth_headers("bob_obj@example.com")

        j_id = self.client.post(
            "/journeys", json={"title": "Alice Journey"}, headers=alice_headers
        ).json()["id"]
        s_id = self.client.post(
            "/sections", json={"journey_id": j_id, "title": "Sec"}, headers=alice_headers
        ).json()["id"]
        proj_id = self.client.post(
            "/topics",
            json={"section_id": s_id, "title": "Alice Proj", "item_type": "project"},
            headers=alice_headers,
        ).json()["id"]
        mod_id = self.client.post(
            "/topics",
            json={"section_id": s_id, "title": "Alice Mod", "item_type": "module"},
            headers=alice_headers,
        ).json()["id"]

        obj = self.client.post(
            f"/topics/{mod_id}/objectives",
            json={"description": "Secret Objective"},
            headers=alice_headers,
        ).json()
        req = self.client.post(
            f"/topics/{proj_id}/requirements",
            json={"description": "Secret Requirement"},
            headers=alice_headers,
        ).json()

        self.assertEqual(
            self.client.get(f"/topics/{mod_id}/objectives", headers=bob_headers).status_code, 403
        )
        self.assertEqual(
            self.client.patch(f"/objectives/{obj['id']}/toggle", headers=bob_headers).status_code, 403
        )
        self.assertEqual(
            self.client.patch(f"/requirements/{req['id']}/toggle", headers=bob_headers).status_code, 403
        )
        self.assertEqual(
            self.client.get(f"/topics/{mod_id}/progress", headers=bob_headers).status_code, 403
        )

    def test_cascade_delete_cleans_up_objectives_and_requirements(self) -> None:
        services = build_container(storage_type="in_memory")
        j_svc, s_svc, t_svc, _, _ = services
        o_svc = build_learning_objective_service(services_tuple=services)
        r_svc = build_project_requirement_service(services_tuple=services)

        journey = j_svc.create_journey("Cascade Track")
        assert journey.id is not None
        section = s_svc.create_section(journey.id, "Phase 1")
        assert section.id is not None
        module = t_svc.create_topic(section.id, "Module", item_type="module")
        project = t_svc.create_topic(section.id, "Project", item_type="project")
        assert module.id is not None and project.id is not None

        obj = o_svc.create_objective(module.id, "Learn internals")
        req = r_svc.create_requirement(project.id, "Ship binary", requirement_type="deliverable")
        assert obj.id is not None and req.id is not None

        j_svc.delete_journey(journey.id)
        self.assertIsNone(o_svc._objective_repo.get_by_id(obj.id))
        self.assertIsNone(r_svc._requirement_repo.get_by_id(req.id))
