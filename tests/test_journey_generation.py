"""Tests for Issue #102: Structured AI Learning Journey Generation."""

import json
import unittest

from masar.application.services import (
    AIService,
    JourneyGenerationService,
)
from masar.application.services.document_extractor import extract_text_from_bytes
from masar.config.settings import Settings
from masar.container import (
    build_container,
    build_journey_generation_service,
    build_learning_objective_service,
    build_project_requirement_service,
)
from masar.domain.exceptions import JourneyGenerationError
from masar.domain.models import Document
from masar.infrastructure.ai import MockAIProvider
from tests.test_pdf_roadmap_extraction import build_multipage_pdf


class TestJourneyGenerationService(unittest.TestCase):
    """Verify structured AI journey generation, validation, grounding, and persistence readiness."""

    def setUp(self) -> None:
        self.mock_ai = MockAIProvider()
        self.ai_service = AIService(ai_provider=self.mock_ai)
        self.generator = JourneyGenerationService(ai_service=self.ai_service)

    def test_generate_from_multipage_pdf_and_persist_to_container(self) -> None:
        page1 = [
            (72, 750, "Distributed Python Engineering Track"),
            (72, 730, "Learn clean domain modeling, relational persistence, and production APIs."),
            (72, 710, "Estimated Duration: 6 weeks"),
            (72, 690, "Weekly Study Schedule: 8 hrs/week across 3 evening blocks"),
            (72, 670, "Goals:"),
            (84, 655, "- Architect layered FastAPI backends"),
            (72, 635, "Expected Outcomes:"),
            (84, 620, "- Ship a container-ready service with automated tests"),
            (72, 600, "Phase 1: Domain & Persistence Foundations (Weeks 1-3)"),
            (72, 580, "Why it matters: Clean boundaries prevent database lock-in."),
            (72, 560, "Module 1: Pure Entities & Repositories"),
            (84, 545, "[ ] Model dataclasses free of ORM imports"),
            (84, 530, "[ ] Implement SQLAlchemy and in-memory adapters"),
        ]
        page2 = [
            (72, 740, "Phase 2: Production API Capstone (Weeks 4-6)"),
            (72, 720, "Project 1: Event Ledger API"),
            (72, 705, "Build an append-only audit API backed by PostgreSQL and Docker."),
            (72, 685, "Requirements:"),
            (84, 670, "[ ] Implement JWT authentication"),
            (72, 650, "Deliverables:"),
            (84, 635, "- Multi-stage Dockerfile and test suite"),
            (72, 615, "Technologies: Python, FastAPI, PostgreSQL, Docker"),
        ]
        pdf_bytes = build_multipage_pdf([page1, page2])
        _, extracted_text = extract_text_from_bytes(pdf_bytes, "distributed_python.pdf")
        document = Document(
            user_id=1,
            filename="distributed_python.pdf",
            file_type="pdf",
            file_size_bytes=len(pdf_bytes),
            extracted_text=extracted_text,
        )

        mock_payload = {
            "title": "Distributed Python Engineering Track",
            "description": "Learn clean domain modeling, relational persistence, and production APIs.",
            "goals": ["Architect layered FastAPI backends"],
            "expected_outcomes": ["Ship a container-ready service with automated tests"],
            "estimated_duration": "6 weeks",
            "weekly_study_schedule": "8 hrs/week across 3 evening blocks",
            "target_skills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
            "phases": [
                {
                    "title": "Phase 1: Domain & Persistence Foundations",
                    "order": 1,
                    "duration": "Weeks 1-3",
                    "why_it_matters": "Clean boundaries prevent database lock-in.",
                    "learning_objectives": ["Separate business logic from storage"],
                    "recommended_priorities": ["Domain first"],
                    "items": [
                        {
                            "title": "Pure Entities & Repositories",
                            "item_type": "module",
                            "order": 1,
                            "description": "Core entities and repository abstractions.",
                            "objectives": [
                                {"description": "Model dataclasses free of ORM imports", "order": 1},
                                {"description": "Implement SQLAlchemy and in-memory adapters", "order": 2},
                            ],
                        }
                    ],
                },
                {
                    "title": "Phase 2: Production API Capstone",
                    "order": 2,
                    "duration": "Weeks 4-6",
                    "why_it_matters": "Applies clean design in a deployable service.",
                    "items": [
                        {
                            "title": "Event Ledger API",
                            "item_type": "project",
                            "order": 1,
                            "description": "Append-only audit API backed by PostgreSQL and Docker.",
                            "project_details": {
                                "description": "Build an append-only audit API backed by PostgreSQL and Docker.",
                                "objectives": ["Enforce authenticated access"],
                                "deliverables": ["Multi-stage Dockerfile and test suite"],
                                "technologies": ["Python", "FastAPI", "PostgreSQL", "Docker"],
                            },
                            "requirements": [
                                {
                                    "description": "Implement JWT authentication",
                                    "requirement_type": "requirement",
                                    "order": 1,
                                },
                                {
                                    "description": "Multi-stage Dockerfile and test suite",
                                    "requirement_type": "deliverable",
                                    "order": 2,
                                },
                            ],
                        }
                    ],
                },
            ],
        }
        self.mock_ai.enqueue_response(f"```json\n{json.dumps(mock_payload)}\n```")

        plan = self.generator.generate_from_document(document, user_id=7)

        # Verify prompt received structured extraction and source content via AIService
        self.assertEqual(len(self.mock_ai.recorded_calls), 1)
        prompt_messages = self.mock_ai.recorded_calls[0]["messages"]
        self.assertIn("STRUCTURED EXTRACTION SUMMARY", prompt_messages[1].content)

        # Verify Journey & Phases
        self.assertEqual(plan.journey.user_id, 7)
        self.assertEqual(plan.journey.title, "Distributed Python Engineering Track")
        self.assertEqual(plan.journey.estimated_duration, "6 weeks")
        self.assertEqual(plan.journey.target_skills, ["Python", "FastAPI", "PostgreSQL", "Docker"])
        self.assertEqual(len(plan.phases), 2)
        self.assertEqual(plan.phases[0].order, 1)
        self.assertEqual(plan.phases[1].order, 2)

        # Verify Modules vs Projects and separated objectives/requirements
        mod_item = plan.phases[0].items[0]
        self.assertEqual(mod_item.item_type, "module")
        self.assertEqual(len(mod_item.objectives), 2)
        self.assertIsNone(mod_item.project_details)

        proj_item = plan.phases[1].items[0]
        self.assertEqual(proj_item.item_type, "project")
        self.assertIsNotNone(proj_item.project_details)
        self.assertEqual(len(proj_item.requirements), 2)
        self.assertEqual(proj_item.requirements[1].requirement_type, "deliverable")

        # Verify GeneratedJourneyPlan passes cleanly into persistence & granular progress
        services = build_container(storage_type="in_memory")
        j_svc, s_svc, t_svc, _, prog_svc = services
        o_svc = build_learning_objective_service(services_tuple=services)
        r_svc = build_project_requirement_service(services_tuple=services)

        saved_j = j_svc.create_journey(
            plan.journey.title,
            plan.journey.description,
            goals=plan.journey.goals,
            expected_outcomes=plan.journey.expected_outcomes,
            estimated_duration=plan.journey.estimated_duration,
            weekly_study_schedule=plan.journey.weekly_study_schedule,
            target_skills=plan.journey.target_skills,
        )
        assert saved_j.id is not None
        for phase in plan.phases:
            saved_s = s_svc.create_section(
                saved_j.id,
                phase.title,
                order=phase.order,
                duration=phase.duration,
                why_it_matters=phase.why_it_matters,
                learning_objectives=phase.learning_objectives,
                recommended_priorities=phase.recommended_priorities,
            )
            assert saved_s.id is not None
            for item in phase.items:
                saved_t = t_svc.create_topic(
                    saved_s.id,
                    item.title,
                    item_type=item.item_type,
                    order=item.order,
                    description=item.description,
                    project_details=item.project_details,
                )
                assert saved_t.id is not None
                for obj in item.objectives:
                    o_svc.create_objective(saved_t.id, obj.description, order=obj.order)
                for req in item.requirements:
                    r_svc.create_requirement(
                        saved_t.id,
                        req.description,
                        requirement_type=req.requirement_type,
                        order=req.order,
                    )

        progress = prog_svc.calculate_journey_progress(saved_j.id)
        self.assertEqual(progress.total_topics, 2)
        self.assertEqual(progress.total_subitems, 4)
        self.assertEqual(progress.total_modules, 1)
        self.assertEqual(progress.total_projects, 1)

    def test_drops_ungrounded_fabricated_skills_and_leaves_missing_fields_optional(self) -> None:
        source_text = (
            "# Python Testing Basics\n\n"
            "## Phase 1: Unit Tests\n"
            "### Module 1: Assertions\n"
            "- Write focused unit assertions in Python\n"
        )
        # AI attempts to hallucinate unrelated skills ("Rust", "Kubernetes") & filler "N/A"
        ai_payload = {
            "title": "Python Testing Basics",
            "estimated_duration": "N/A",
            "weekly_study_schedule": None,
            "target_skills": ["Python", "Rust", "Kubernetes"],
            "phases": [
                {
                    "title": "Phase 1: Unit Tests",
                    "order": 1,
                    "items": [
                        {
                            "title": "Assertions",
                            "item_type": "module",
                            "order": 1,
                            "objectives": [{"description": "Write focused unit assertions in Python", "order": 1}],
                        }
                    ],
                }
            ],
        }
        self.mock_ai.enqueue_response(json.dumps(ai_payload))

        plan = self.generator.generate_from_document(source_text, filename="testing.md")
        self.assertEqual(plan.journey.estimated_duration, "")
        self.assertEqual(plan.journey.weekly_study_schedule, "")
        self.assertEqual(plan.journey.target_skills, ["Python"])

    def test_malformed_empty_or_invalid_ai_outputs_raise_journey_generation_error(self) -> None:
        source_text = "# Valid Doc\n## Phase 1: Basics\n### Module 1: Intro\nLearn fundamentals."

        # 1. Non-JSON output
        self.mock_ai.enqueue_response("Sure, here is a great plan for you without any JSON.")
        with self.assertRaises(JourneyGenerationError):
            self.generator.generate_from_document(source_text)

        # 2. Empty phases
        self.mock_ai.enqueue_response(json.dumps({"title": "Valid Doc", "phases": []}))
        with self.assertRaises(JourneyGenerationError):
            self.generator.generate_from_document(source_text)

        # 3. Module illegally attaching project_details
        self.mock_ai.enqueue_response(
            json.dumps(
                {
                    "title": "Valid Doc",
                    "phases": [
                        {
                            "title": "Phase 1: Basics",
                            "order": 1,
                            "items": [
                                {
                                    "title": "Intro Module",
                                    "item_type": "module",
                                    "order": 1,
                                    "project_details": {"description": "Invalid on module"},
                                }
                            ],
                        }
                    ],
                }
            )
        )
        with self.assertRaises(JourneyGenerationError):
            self.generator.generate_from_document(source_text)

        # 4. Checklist compressed into topic title
        self.mock_ai.enqueue_response(
            json.dumps(
                {
                    "title": "Valid Doc",
                    "phases": [
                        {
                            "title": "Phase 1: Basics",
                            "order": 1,
                            "items": [
                                {
                                    "title": "[ ] Step 1 [ ] Step 2",
                                    "item_type": "module",
                                    "order": 1,
                                }
                            ],
                        }
                    ],
                }
            )
        )
        with self.assertRaises(JourneyGenerationError):
            self.generator.generate_from_document(source_text)

    def test_container_builds_journey_generation_service_with_mock_provider(self) -> None:
        svc = build_journey_generation_service(
            settings=Settings(storage_type="in_memory", environment="testing", ai_provider="mock")
        )
        self.assertIsInstance(svc, JourneyGenerationService)
