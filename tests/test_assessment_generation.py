"""Unit and integration tests for AI-powered MCQ assessment generation."""

import json
import unittest

from masar.application.services.ai_service import AIService
from masar.application.services.assessment_generation_service import (
    AssessmentGenerationService,
)
from masar.application.services.journey_service import JourneyService
from masar.application.services.learning_objective_service import (
    LearningObjectiveService,
)
from masar.application.services.note_service import NoteService
from masar.application.services.project_requirement_service import (
    ProjectRequirementService,
)
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions.ai import AIError
from masar.domain.exceptions.assessment import (
    InsufficientTopicContextError,
    InvalidAssessmentDataError,
)
from masar.domain.exceptions.base import AccessDeniedError, InvalidIdError
from masar.domain.exceptions.topic import TopicNotFoundError
from masar.domain.models.project_details import ProjectDetails
from masar.infrastructure.ai.mock_provider import MockAIProvider
from masar.infrastructure.repositories.in_memory.assessment_repository import (
    InMemoryAssessmentRepository,
)
from masar.infrastructure.repositories.in_memory.journey_repository import (
    InMemoryJourneyRepository,
)
from masar.infrastructure.repositories.in_memory.learning_objective_repository import (
    InMemoryLearningObjectiveRepository,
)
from masar.infrastructure.repositories.in_memory.note_repository import (
    InMemoryNoteRepository,
)
from masar.infrastructure.repositories.in_memory.project_requirement_repository import (
    InMemoryProjectRequirementRepository,
)
from masar.infrastructure.repositories.in_memory.section_repository import (
    InMemorySectionRepository,
)
from masar.infrastructure.repositories.in_memory.topic_repository import (
    InMemoryTopicRepository,
)


def _valid_ai_payload(
    *,
    count: int = 3,
    difficulty: str = "medium",
    title: str = "Database Indexing Mastery Quiz",
) -> dict[str, object]:
    questions = []
    for idx in range(count):
        questions.append(
            {
                "prompt": f"Question {idx + 1}: How does a B-tree index accelerate range queries?",
                "options": [
                    f"Sorted leaf nodes enable sequential range scans ({idx})",
                    f"It encrypts every table row in memory ({idx})",
                    f"It removes the primary key constraint ({idx})",
                    f"It disables transaction isolation ({idx})",
                ],
                "correct_option_index": 0,
                "explanation": "B-tree leaf nodes maintain sorted keys with sibling pointers, allowing fast range traversal.",
                "tested_concept": f"B-Tree Indexing Concept {idx + 1}",
                "difficulty": difficulty,
            }
        )
    return {"title": title, "questions": questions}


class TestAssessmentGenerationService(unittest.TestCase):
    """Test suite verifying context assembly, structured validation, error handling, and persistence."""

    def setUp(self) -> None:
        self.journey_repo = InMemoryJourneyRepository()
        self.section_repo = InMemorySectionRepository()
        self.topic_repo = InMemoryTopicRepository()
        self.note_repo = InMemoryNoteRepository()
        self.assessment_repo = InMemoryAssessmentRepository()
        self.objective_repo = InMemoryLearningObjectiveRepository()
        self.requirement_repo = InMemoryProjectRequirementRepository()

        self.journey_service = JourneyService(
            self.journey_repo,
            section_repository=self.section_repo,
            topic_repository=self.topic_repo,
            note_repository=self.note_repo,
        )
        self.section_service = SectionService(
            self.section_repo,
            journey_repository=self.journey_repo,
            topic_repository=self.topic_repo,
            note_repository=self.note_repo,
        )
        self.topic_service = TopicService(
            self.topic_repo,
            section_repository=self.section_repo,
            note_repository=self.note_repo,
            journey_repository=self.journey_repo,
        )
        self.note_service = NoteService(
            self.note_repo,
            topic_repository=self.topic_repo,
            section_repository=self.section_repo,
            journey_repository=self.journey_repo,
        )
        self.learning_objective_service = LearningObjectiveService(
            self.objective_repo,
            self.topic_repo,
            section_repository=self.section_repo,
            journey_repository=self.journey_repo,
        )
        self.project_requirement_service = ProjectRequirementService(
            self.requirement_repo,
            self.topic_repo,
            section_repository=self.section_repo,
            journey_repository=self.journey_repo,
        )

        self.mock_provider = MockAIProvider()
        self.ai_service = AIService(self.mock_provider)
        self.service = AssessmentGenerationService(
            ai_service=self.ai_service,
            journey_service=self.journey_service,
            section_service=self.section_service,
            topic_service=self.topic_service,
            note_service=self.note_service,
            assessment_repository=self.assessment_repo,
            learning_objective_service=self.learning_objective_service,
            project_requirement_service=self.project_requirement_service,
        )

        self.user_id = 1
        self.other_user_id = 2
        self.journey = self.journey_service.create_journey(
            title="Backend Engineering Track",
            description="Deep dive into relational storage, indexing, and API architecture.",
            user_id=self.user_id,
        )
        self.section = self.section_service.create_section(
            journey_id=self.journey.id or 1,
            title="Storage Engines & Query Performance",
            user_id=self.user_id,
        )
        self.topic = self.topic_service.create_topic(
            section_id=self.section.id or 1,
            title="B-Tree Indexes",
            user_id=self.user_id,
        )
        self.note_service.create_note(
            topic_id=self.topic.id or 1,
            content="Composite index column order follows the leftmost prefix rule.",
            user_id=self.user_id,
        )
        self.note_service.create_note(
            topic_id=self.topic.id or 1,
            content="Covering indexes include all queried columns to avoid heap fetches.",
            user_id=self.user_id,
        )

    def test_generate_assessment_supplies_full_context_and_persists(self) -> None:
        self.mock_provider.enqueue_response(
            json.dumps(_valid_ai_payload(count=3, difficulty="hard"))
        )

        assessment = self.service.generate_assessment(
            topic_id=self.topic.id or 1,
            user_id=self.user_id,
            question_count=3,
            difficulty="HARD",
        )

        self.assertIsNotNone(assessment.id)
        self.assertEqual(assessment.topic_id, self.topic.id)
        self.assertEqual(assessment.user_id, self.user_id)
        self.assertEqual(assessment.title, "Database Indexing Mastery Quiz")
        self.assertEqual(len(assessment.questions), 3)

        for index, question in enumerate(assessment.questions):
            self.assertEqual(question.order_index, index)
            self.assertEqual(len(question.options), 4)
            self.assertEqual(question.correct_option_index, 0)
            self.assertTrue(question.explanation)
            self.assertTrue(question.tested_concept)
            self.assertEqual(question.difficulty, "hard")

        # Verify persisted in AssessmentRepository
        persisted = self.assessment_repo.get_assessment_by_id(assessment.id or 0)
        self.assertIsNotNone(persisted)
        assert persisted is not None
        self.assertEqual(len(persisted.questions), 3)
        self.assertEqual(persisted.questions[0].difficulty, "hard")

        # Verify context sent to AI provider
        self.assertEqual(len(self.mock_provider.recorded_calls), 1)
        recorded = self.mock_provider.recorded_calls[0]
        combined_prompt = "\n".join(msg.content for msg in recorded["messages"])
        self.assertIn("Backend Engineering Track", combined_prompt)
        self.assertIn("Deep dive into relational storage, indexing, and API architecture.", combined_prompt)
        self.assertIn("Storage Engines & Query Performance", combined_prompt)
        self.assertIn("B-Tree Indexes", combined_prompt)
        self.assertIn("leftmost prefix rule", combined_prompt)
        self.assertIn("Covering indexes include all queried columns", combined_prompt)
        self.assertIn("3", combined_prompt)
        self.assertIn("hard", combined_prompt.lower())

    def test_generate_assessment_accepts_fenced_json_and_dry_run_without_persist(self) -> None:
        fenced = (
            "Here is your custom topic quiz:\n```json\n"
            + json.dumps(_valid_ai_payload(count=2, difficulty="easy"))
            + "\n```\nGood luck!"
        )
        self.mock_provider.enqueue_response(fenced)

        assessment = self.service.generate_assessment(
            topic_id=self.topic.id or 1,
            user_id=self.user_id,
            question_count=2,
            difficulty="easy",
            persist=False,
        )

        self.assertIsNone(assessment.id)
        self.assertEqual(len(assessment.questions), 2)
        self.assertEqual(assessment.questions[0].difficulty, "easy")
        self.assertEqual(
            self.assessment_repo.list_assessments_by_user(self.user_id),
            [],
        )

    def test_generate_assessment_rejects_malformed_or_incomplete_ai_responses(self) -> None:
        invalid_payloads = [
            "",
            "Here are some questions for you without JSON.",
            json.dumps(["not", "an", "object"]),
            json.dumps({"title": "Quiz"}),  # missing questions
            json.dumps(_valid_ai_payload(count=2, difficulty="medium")),  # wrong count when 3 requested
            json.dumps(
                {
                    "title": "Quiz",
                    "questions": [
                        {
                            "prompt": "Valid Q1",
                            "options": ["A", "B", "C", "D"],
                            "correct_option_index": 1,
                            "explanation": "B is right.",
                            "tested_concept": "Concept 1",
                            "difficulty": "medium",
                        },
                        {
                            # Malformed Q2 (only 3 options) must fail whole batch
                            "prompt": "Broken Q2",
                            "options": ["A", "B", "C"],
                            "correct_option_index": 0,
                            "explanation": "A is right.",
                            "tested_concept": "Concept 2",
                            "difficulty": "medium",
                        },
                        {
                            "prompt": "Valid Q3",
                            "options": ["W", "X", "Y", "Z"],
                            "correct_option_index": 2,
                            "explanation": "Y is right.",
                            "tested_concept": "Concept 3",
                            "difficulty": "medium",
                        },
                    ],
                }
            ),
            json.dumps(
                {
                    "title": "Quiz",
                    "questions": [
                        {
                            "prompt": "Bad index Q",
                            "options": ["A", "B", "C", "D"],
                            "correct_option_index": 5,
                            "explanation": "Out of bounds.",
                            "tested_concept": "Bounds",
                            "difficulty": "medium",
                        }
                    ]
                    * 3,
                }
            ),
            json.dumps(
                {
                    "title": "Quiz",
                    "questions": [
                        {
                            "prompt": "Duplicate options Q",
                            "options": ["Same", "Same", "C", "D"],
                            "correct_option_index": 0,
                            "explanation": "Duplicate options.",
                            "tested_concept": "Options",
                            "difficulty": "medium",
                        }
                    ]
                    * 3,
                }
            ),
            json.dumps(
                {
                    "title": "Quiz",
                    "questions": [
                        {
                            "prompt": "Missing explanation Q",
                            "options": ["A", "B", "C", "D"],
                            "correct_option_index": 0,
                            "explanation": "   ",
                            "tested_concept": "Concept",
                            "difficulty": "medium",
                        }
                    ]
                    * 3,
                }
            ),
            json.dumps(
                {
                    "title": "Quiz",
                    "questions": [
                        {
                            "prompt": "Bad difficulty Q",
                            "options": ["A", "B", "C", "D"],
                            "correct_option_index": 0,
                            "explanation": "Valid explanation.",
                            "tested_concept": "Concept",
                            "difficulty": "nightmare",
                        }
                    ]
                    * 3,
                }
            ),
        ]

        for payload in invalid_payloads:
            with self.subTest(payload=payload[:80]):
                self.mock_provider.reset()
                self.mock_provider.enqueue_response(payload)
                with self.assertRaises(InvalidAssessmentDataError):
                    self.service.generate_assessment(
                        topic_id=self.topic.id or 1,
                        user_id=self.user_id,
                        question_count=3,
                        difficulty="medium",
                    )

        # Ensure zero malformed assessments were persisted
        self.assertEqual(
            self.assessment_repo.list_assessments_by_user(self.user_id),
            [],
        )

    def test_generate_assessment_validates_inputs_and_ownership(self) -> None:
        with self.assertRaises(InvalidIdError):
            self.service.generate_assessment(topic_id=0, user_id=self.user_id)

        with self.assertRaises(InvalidIdError):
            self.service.generate_assessment(topic_id=self.topic.id or 1, user_id=0)

        with self.assertRaises(InvalidAssessmentDataError):
            self.service.generate_assessment(
                topic_id=self.topic.id or 1,
                user_id=self.user_id,
                question_count=0,
            )

        with self.assertRaises(InvalidAssessmentDataError):
            self.service.generate_assessment(
                topic_id=self.topic.id or 1,
                user_id=self.user_id,
                question_count=25,
            )

        with self.assertRaises(InvalidAssessmentDataError):
            self.service.generate_assessment(
                topic_id=self.topic.id or 1,
                user_id=self.user_id,
                difficulty="extreme",
            )

        with self.assertRaises(TopicNotFoundError):
            self.service.generate_assessment(topic_id=99999, user_id=self.user_id)

        with self.assertRaises(AccessDeniedError):
            self.service.generate_assessment(
                topic_id=self.topic.id or 1,
                user_id=self.other_user_id,
            )

        # Provider must not have been called when pre-checks fail
        self.assertEqual(len(self.mock_provider.recorded_calls), 0)

    def test_generate_assessment_handles_topic_with_no_notes(self) -> None:
        empty_notes_topic = self.topic_service.create_topic(
            section_id=self.section.id or 1,
            title="Write-Ahead Logging",
            user_id=self.user_id,
        )
        self.mock_provider.enqueue_response(
            json.dumps(_valid_ai_payload(count=2, difficulty="medium", title="WAL Basics Quiz"))
        )

        assessment = self.service.generate_assessment(
            topic_id=empty_notes_topic.id or 1,
            user_id=self.user_id,
            question_count=2,
            difficulty="medium",
        )

        self.assertEqual(assessment.title, "WAL Basics Quiz")
        self.assertEqual(len(assessment.questions), 2)
        combined_prompt = "\n".join(
            msg.content for msg in self.mock_provider.recorded_calls[0]["messages"]
        )
        self.assertIn("Write-Ahead Logging", combined_prompt)
        self.assertIn("No study notes recorded", combined_prompt)

    def test_generate_assessment_propagates_ai_provider_errors(self) -> None:
        self.mock_provider.set_error(AIError("Provider timeout"))
        with self.assertRaises(AIError):
            self.service.generate_assessment(
                topic_id=self.topic.id or 1,
                user_id=self.user_id,
            )

    def test_prompt_prioritizes_topic_subject_over_parent_context(self) -> None:
        self.mock_provider.enqueue_response(
            json.dumps({"status": "ok", **_valid_ai_payload(count=2, difficulty="medium")})
        )

        self.service.generate_assessment(
            topic_id=self.topic.id or 1,
            user_id=self.user_id,
            question_count=2,
            difficulty="medium",
            persist=False,
        )

        messages = self.mock_provider.recorded_calls[0]["messages"]
        system_prompt = messages[0].content
        user_prompt = messages[1].content

        self.assertIn("Topic Title and Topic Study Notes are the AUTHORITATIVE definition", system_prompt)
        self.assertIn("MUST NEVER override", system_prompt)
        self.assertIn('"status": "insufficient_context"', system_prompt)

        primary_idx = user_prompt.index("Primary Assessment Subject (Authoritative):")
        topic_idx = user_prompt.index("Topic Title: B-Tree Indexes")
        notes_idx = user_prompt.index("leftmost prefix rule")
        secondary_idx = user_prompt.index("Secondary Parent Context")
        journey_idx = user_prompt.index("Journey Title: Backend Engineering Track")
        self.assertLess(primary_idx, topic_idx)
        self.assertLess(topic_idx, notes_idx)
        self.assertLess(notes_idx, secondary_idx)
        self.assertLess(secondary_idx, journey_idx)

    def test_batman_conflicting_topic_without_notes_returns_insufficient_context(self) -> None:
        dotnet_journey = self.journey_service.create_journey(
            title="Production-Ready .NET Backend Sprint",
            description="4-week sprint covering Clean Architecture, DDD, EF Core, and cloud readiness.",
            user_id=self.user_id,
        )
        arch_section = self.section_service.create_section(
            journey_id=dotnet_journey.id or 1,
            title="Week 1: Advanced Architecture & Clean Code Foundations",
            user_id=self.user_id,
        )
        batman_topic = self.topic_service.create_topic(
            section_id=arch_section.id or 1,
            title="Batman",
            user_id=self.user_id,
        )

        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "insufficient_context",
                    "message": "Topic 'Batman' conflicts with the parent .NET architecture section and has no study notes.",
                }
            )
        )

        with self.assertRaises(InsufficientTopicContextError) as ctx:
            self.service.generate_assessment(
                topic_id=batman_topic.id or 1,
                user_id=self.user_id,
                question_count=3,
                difficulty="medium",
            )

        error_text = str(ctx.exception).lower()
        self.assertIn("batman", error_text)
        self.assertIn("study notes", error_text)
        self.assertEqual(
            self.assessment_repo.list_assessments_by_topic(
                batman_topic.id or 1,
                self.user_id,
            ),
            [],
        )

        # Ensure Batman (and not Clean Architecture fallback) was sent as primary subject
        user_prompt = self.mock_provider.recorded_calls[0]["messages"][1].content
        self.assertLess(
            user_prompt.index("Topic Title: Batman"),
            user_prompt.index("Section Title: Week 1: Advanced Architecture"),
        )

    def test_batman_topic_with_explicit_notes_generates_topic_focused_questions(self) -> None:
        dotnet_journey = self.journey_service.create_journey(
            title="Production-Ready .NET Backend Sprint",
            description="Clean Architecture and distributed backend concepts.",
            user_id=self.user_id,
        )
        arch_section = self.section_service.create_section(
            journey_id=dotnet_journey.id or 1,
            title="Week 1: Advanced Architecture & Clean Code Foundations",
            user_id=self.user_id,
        )
        batman_topic = self.topic_service.create_topic(
            section_id=arch_section.id or 1,
            title="Batman",
            user_id=self.user_id,
        )
        self.note_service.create_note(
            topic_id=batman_topic.id or 1,
            content="Focus on detective forensics in Gotham and the 1939 Detective Comics #27 debut.",
            user_id=self.user_id,
        )

        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "ok",
                    "title": "Batman Comics & Forensics Assessment",
                    "questions": [
                        {
                            "prompt": "In which 1939 issue did Batman first appear?",
                            "options": [
                                "Detective Comics #27",
                                "Action Comics #1",
                                "Batman #1",
                                "World's Finest #1",
                            ],
                            "correct_option_index": 0,
                            "explanation": "Batman debuted in Detective Comics #27 in May 1939.",
                            "tested_concept": "Batman Publication Origin",
                            "difficulty": "easy",
                        },
                        {
                            "prompt": "Which investigative strength primarily sets Batman apart in Gotham stories?",
                            "options": [
                                "Deductive forensic analysis",
                                "Kryptonian heat vision",
                                "Speed Force manipulation",
                                "Atlantean telepathy",
                            ],
                            "correct_option_index": 0,
                            "explanation": "Batman is known as the World's Greatest Detective relying on forensic skill.",
                            "tested_concept": "Detective Forensics",
                            "difficulty": "easy",
                        },
                    ],
                }
            )
        )

        assessment = self.service.generate_assessment(
            topic_id=batman_topic.id or 1,
            user_id=self.user_id,
            question_count=2,
            difficulty="easy",
        )

        self.assertEqual(assessment.title, "Batman Comics & Forensics Assessment")
        self.assertEqual(len(assessment.questions), 2)
        self.assertIn("Detective Comics #27", assessment.questions[0].options)
        combined = "\n".join(msg.content for msg in self.mock_provider.recorded_calls[0]["messages"])
        self.assertIn("Detective Comics #27 debut", combined)

    def test_valid_technical_topic_without_notes_generates_topic_assessment(self) -> None:
        docker_topic = self.topic_service.create_topic(
            section_id=self.section.id or 1,
            title="Docker Multi-Stage Builds",
            user_id=self.user_id,
        )
        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "ok",
                    "title": "Docker Multi-Stage Builds Quiz",
                    "questions": [
                        {
                            "prompt": "Why do multi-stage Dockerfiles use a final runtime stage?",
                            "options": [
                                "To exclude build tools and reduce final image size",
                                "To disable layer caching across builds",
                                "To embed host kernel headers inside containers",
                                "To require root privileges at container startup",
                            ],
                            "correct_option_index": 0,
                            "explanation": "Copying only compiled artifacts leaves SDKs behind and shrinks the image.",
                            "tested_concept": "Image Size Optimization",
                            "difficulty": "medium",
                        }
                    ],
                }
            )
        )

        assessment = self.service.generate_assessment(
            topic_id=docker_topic.id or 1,
            user_id=self.user_id,
            question_count=1,
            difficulty="medium",
        )

        self.assertEqual(assessment.title, "Docker Multi-Stage Builds Quiz")
        self.assertEqual(len(assessment.questions), 1)
        self.assertEqual(assessment.questions[0].tested_concept, "Image Size Optimization")

    def test_placeholder_topic_without_notes_raises_insufficient_context_before_ai_call(self) -> None:
        placeholder = self.topic_service.create_topic(
            section_id=self.section.id or 1,
            title="Chapter 1",
            user_id=self.user_id,
        )

        with self.assertRaises(InsufficientTopicContextError) as ctx:
            self.service.generate_assessment(
                topic_id=placeholder.id or 1,
                user_id=self.user_id,
                question_count=2,
            )

        self.assertIn("study notes", str(ctx.exception).lower())
        self.assertEqual(len(self.mock_provider.recorded_calls), 0)

        # Adding descriptive study notes resolves the insufficient context blocker
        self.note_service.create_note(
            topic_id=placeholder.id or 1,
            content="Covers TCP three-way handshake and congestion control.",
            user_id=self.user_id,
        )
        self.mock_provider.enqueue_response(
            json.dumps({"status": "ok", **_valid_ai_payload(count=2, difficulty="medium", title="TCP Basics")})
        )
        assessment = self.service.generate_assessment(
            topic_id=placeholder.id or 1,
            user_id=self.user_id,
            question_count=2,
            difficulty="medium",
        )
        self.assertEqual(assessment.title, "TCP Basics")
        self.assertEqual(len(self.mock_provider.recorded_calls), 1)

    def test_long_hard_explanations_are_gracefully_fitted_within_bounds(self) -> None:
        long_explanation = (
            "Semantic chunking splits documents based on embedding similarity shifts. " * 35
        ).strip()
        self.assertGreater(len(long_explanation), 2000)

        payload = _valid_ai_payload(count=2, difficulty="hard", title="RAG Chunking Assessment")
        questions = payload["questions"]
        assert isinstance(questions, list)
        questions[0]["explanation"] = long_explanation
        questions[1]["explanation"] = long_explanation

        self.mock_provider.enqueue_response(json.dumps({"status": "ok", **payload}))

        assessment = self.service.generate_assessment(
            topic_id=self.topic.id or 1,
            user_id=self.user_id,
            question_count=2,
            difficulty="hard",
        )

        self.assertEqual(len(assessment.questions), 2)
        for q in assessment.questions:
            self.assertLessEqual(len(q.explanation), 2000)
            self.assertTrue(q.explanation.endswith(".") or q.explanation.endswith("…"))

    def test_roadmap_module_without_notes_uses_description_objectives_and_phase_context(
        self,
    ) -> None:
        ai_journey = self.journey_service.create_journey(
            title="AI Engineer Roadmap",
            description="Practical curriculum for production LLM systems.",
            user_id=self.user_id,
            goals=["Master cost-efficient LLM applications"],
            target_skills=["Token budgeting", "Prompt optimization"],
        )
        phase = self.section_service.create_section(
            journey_id=ai_journey.id or 1,
            title="Weeks 3-4",
            user_id=self.user_id,
            duration="2 weeks",
            why_it_matters="Build real AI applications by understanding LLM technology, not just API calls.",
            learning_objectives=["Temperature and model parameters"],
        )
        self.topic_service.create_topic(
            section_id=phase.id or 1,
            title="Tokens and tokenization",
            user_id=self.user_id,
            item_type="module",
            description="Understand BPE subwords and token limits",
        )
        cost_topic = self.topic_service.create_topic(
            section_id=phase.id or 1,
            title="Cost management",
            user_id=self.user_id,
            item_type="module",
            description="Estimate and control token usage",
        )
        self.learning_objective_service.create_objective(
            cost_topic.id or 1,
            "Calculate input/output token spend across model tiers",
            user_id=self.user_id,
        )

        # No study notes exist for cost_topic; description, objectives, and phase metadata supply rich scope.
        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "ok",
                    **_valid_ai_payload(
                        count=2,
                        difficulty="medium",
                        title="LLM Cost Management Quiz",
                    ),
                }
            )
        )
        assessment = self.service.generate_assessment(
            topic_id=cost_topic.id or 1,
            user_id=self.user_id,
            question_count=2,
            difficulty="medium",
        )
        self.assertEqual(assessment.title, "LLM Cost Management Quiz")

        sys_prompt = self.mock_provider.recorded_calls[0]["messages"][0].content
        user_prompt = self.mock_provider.recorded_calls[0]["messages"][1].content
        self.assertIn("Empty Topic Study Notes alone is NOT a reason to reject", sys_prompt)
        self.assertIn("Topic Title: Cost management", user_prompt)
        self.assertIn("Item Type: module", user_prompt)
        self.assertIn("Topic Description: Estimate and control token usage", user_prompt)
        self.assertIn(
            "Calculate input/output token spend across model tiers",
            user_prompt,
        )
        self.assertIn("Why This Section Matters: Build real AI applications", user_prompt)
        self.assertIn("Other Items in Same Section", user_prompt)
        self.assertIn("Tokens and tokenization", user_prompt)
        self.assertIn("Journey Goals: Master cost-efficient LLM applications", user_prompt)
        self.assertIn("Journey Target Skills: Token budgeting; Prompt optimization", user_prompt)

    def test_placeholder_title_with_description_or_project_details_passes_preflight(
        self,
    ) -> None:
        generic_named_module = self.topic_service.create_topic(
            section_id=self.section.id or 1,
            title="Module 1",
            user_id=self.user_id,
            item_type="module",
            description="Compare B-Tree and LSM write amplification trade-offs.",
        )
        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "ok",
                    **_valid_ai_payload(count=2, difficulty="medium", title="Module 1 Quiz"),
                }
            )
        )
        assessment = self.service.generate_assessment(
            topic_id=generic_named_module.id or 1,
            user_id=self.user_id,
            question_count=2,
            difficulty="medium",
        )
        self.assertEqual(assessment.title, "Module 1 Quiz")

        project_item = self.topic_service.create_topic(
            section_id=self.section.id or 1,
            title="AI Customer Support Assistant",
            user_id=self.user_id,
            item_type="project",
            description="Multi-turn support assistant with tool calling and cost caps.",
            project_details=ProjectDetails(
                description="Implement streaming chat with strict per-session token budget.",
                deliverables=["Cost tracker middleware"],
                technologies=["Python", "FastAPI"],
            ),
        )
        self.project_requirement_service.create_requirement(
            project_item.id or 1,
            "Log prompt and completion token counts for every request",
            user_id=self.user_id,
        )
        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "ok",
                    **_valid_ai_payload(count=2, difficulty="medium", title="Project Architecture Quiz"),
                }
            )
        )
        project_assessment = self.service.generate_assessment(
            topic_id=project_item.id or 1,
            user_id=self.user_id,
            question_count=2,
            difficulty="medium",
        )
        self.assertEqual(project_assessment.title, "Project Architecture Quiz")
        proj_prompt = self.mock_provider.recorded_calls[1]["messages"][1].content
        self.assertIn("Project Scope & Requirements:", proj_prompt)
        self.assertIn("Cost tracker middleware", proj_prompt)
        self.assertIn("Log prompt and completion token counts for every request", proj_prompt)


if __name__ == "__main__":
    unittest.main()
