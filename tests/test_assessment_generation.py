"""Unit and integration tests for AI-powered MCQ assessment generation."""

import json
import unittest

from masar.application.services.ai_service import AIService
from masar.application.services.assessment_generation_service import (
    AssessmentGenerationService,
)
from masar.application.services.journey_service import JourneyService
from masar.application.services.note_service import NoteService
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions.ai import AIError
from masar.domain.exceptions.assessment import InvalidAssessmentDataError
from masar.domain.exceptions.base import AccessDeniedError, InvalidIdError
from masar.domain.exceptions.topic import TopicNotFoundError
from masar.infrastructure.ai.mock_provider import MockAIProvider
from masar.infrastructure.repositories.in_memory.assessment_repository import (
    InMemoryAssessmentRepository,
)
from masar.infrastructure.repositories.in_memory.journey_repository import (
    InMemoryJourneyRepository,
)
from masar.infrastructure.repositories.in_memory.note_repository import (
    InMemoryNoteRepository,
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

        self.mock_provider = MockAIProvider()
        self.ai_service = AIService(self.mock_provider)
        self.service = AssessmentGenerationService(
            ai_service=self.ai_service,
            journey_service=self.journey_service,
            section_service=self.section_service,
            topic_service=self.topic_service,
            note_service=self.note_service,
            assessment_repository=self.assessment_repo,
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


if __name__ == "__main__":
    unittest.main()
