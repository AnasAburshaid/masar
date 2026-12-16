"""Tests for AI-powered flashcard and short MCQ revision quiz generation (#91)."""

import json
import unittest

from masar.application.services.ai_service import AIService
from masar.application.services.assessment_service import AssessmentService
from masar.application.services.journey_service import JourneyService
from masar.application.services.learning_objective_service import (
    LearningObjectiveService,
)
from masar.application.services.note_service import NoteService
from masar.application.services.project_requirement_service import (
    ProjectRequirementService,
)
from masar.application.services.revision_generation_service import RevisionGenerationService
from masar.application.services.revision_service import RevisionService
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions import AccessDeniedError
from masar.domain.exceptions.assessment import (
    InsufficientTopicContextError,
    InvalidAssessmentDataError,
)
from masar.domain.exceptions.revision import InvalidRevisionDataError
from masar.infrastructure.ai.mock_provider import MockAIProvider
from masar.infrastructure.repositories.in_memory import (
    InMemoryAssessmentRepository,
    InMemoryJourneyRepository,
    InMemoryLearningObjectiveRepository,
    InMemoryNoteRepository,
    InMemoryProjectRequirementRepository,
    InMemoryRevisionRepository,
    InMemorySectionRepository,
    InMemoryTopicRepository,
)


def _flashcards_json(items: list[tuple[str, str, int | None]]) -> str:
    return json.dumps(
        {
            "status": "ok",
            "flashcards": [
                {"front": front, "back": back, "topic_id": tid}
                for front, back, tid in items
            ],
        }
    )


def _quiz_json(title: str, concepts: list[tuple[str, str]]) -> str:
    return json.dumps(
        {
            "status": "ok",
            "title": title,
            "questions": [
                {
                    "prompt": f"Revision check: {prompt}",
                    "options": ["Correct Choice", "Distractor 1", "Distractor 2", "Distractor 3"],
                    "correct_option_index": 0,
                    "explanation": f"Explanation covering {concept}.",
                    "tested_concept": concept,
                    "difficulty": "medium",
                }
                for prompt, concept in concepts
            ],
        }
    )


class TestRevisionGenerationService(unittest.TestCase):
    """Verify AI flashcard and short MCQ revision quiz generation, reuse, and safeguards."""

    def setUp(self) -> None:
        self.mock_provider = MockAIProvider()
        self.ai_service = AIService(provider=self.mock_provider)
        self.journey_repo = InMemoryJourneyRepository()
        self.section_repo = InMemorySectionRepository()
        self.topic_repo = InMemoryTopicRepository()
        self.note_repo = InMemoryNoteRepository()
        self.assessment_repo = InMemoryAssessmentRepository()
        self.revision_repo = InMemoryRevisionRepository()
        self.objective_repo = InMemoryLearningObjectiveRepository()
        self.requirement_repo = InMemoryProjectRequirementRepository()

        self.revision_service = RevisionService(
            revision_repository=self.revision_repo,
            topic_repository=self.topic_repo,
            section_repository=self.section_repo,
            journey_repository=self.journey_repo,
            assessment_repository=self.assessment_repo,
        )
        self.journey_service = JourneyService(self.journey_repo)
        self.section_service = SectionService(self.section_repo, self.journey_repo)
        self.topic_service = TopicService(
            self.topic_repo,
            self.section_repo,
            self.note_repo,
            self.journey_repo,
            revision_service=self.revision_service,
        )
        self.note_service = NoteService(
            self.note_repo,
            self.topic_repo,
            self.section_repo,
            self.journey_repo,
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
        self.assessment_service = AssessmentService(self.assessment_repo, self.topic_service)
        self.rev_gen_service = RevisionGenerationService(
            ai_service=self.ai_service,
            revision_repository=self.revision_repo,
            assessment_repository=self.assessment_repo,
            journey_service=self.journey_service,
            section_service=self.section_service,
            topic_service=self.topic_service,
            note_service=self.note_service,
            learning_objective_service=self.learning_objective_service,
            project_requirement_service=self.project_requirement_service,
        )

    def _create_completed_target(
        self,
        *,
        user_id: int = 1,
        journey_title: str = "Distributed Systems",
        journey_desc: str = "Building reliable backend systems",
        section_title: str = "Consensus & Replication",
        topics: list[tuple[str, list[str]]] | None = None,
    ) -> tuple[int, int, list[int]]:
        journey = self.journey_service.create_journey(journey_title, journey_desc, user_id=user_id)
        assert journey.id is not None
        section = self.section_service.create_section(journey.id, section_title, user_id=user_id)
        assert section.id is not None
        topic_defs = topics or [
            ("Raft Leader Election", ["Randomized election timeouts prevent split votes."])
        ]
        topic_ids: list[int] = []
        for title, notes in topic_defs:
            t = self.topic_service.create_topic(section.id, title, user_id=user_id)
            assert t.id is not None
            for n in notes:
                self.note_service.create_note(t.id, n, user_id=user_id)
            self.topic_service.set_topic_completion(t.id, True, user_id=user_id)
            topic_ids.append(t.id)
        return journey.id, section.id, topic_ids

    def test_generate_persist_reuse_and_regenerate_flashcards_for_topic_and_section(self) -> None:
        _, section_id, topic_ids = self._create_completed_target(
            topics=[
                ("Raft Leader Election", ["Election timeout ranges 150-300ms."]),
                ("Log Replication", ["Leader appends entries and replicates via AppendEntries RPC."]),
            ]
        )
        t1_id, t2_id = topic_ids

        # 1. Topic flashcards: generated from topic+notes, persisted, and reused without extra AI calls.
        self.mock_provider.enqueue_response(
            _flashcards_json(
                [
                    ("Why does Raft randomize election timeouts?", "To avoid repeated split votes.", t1_id),
                    ("What happens if a follower hears no heartbeat?", "It transitions to Candidate.", t1_id),
                ]
            )
        )
        cards_1 = self.rev_gen_service.generate_flashcards(
            1, "topic", t1_id, flashcard_count=2
        )
        self.assertEqual(len(cards_1), 2)
        self.assertEqual(len(self.mock_provider.recorded_calls), 1)
        prompt_sent = self.mock_provider.recorded_calls[0]["messages"][1].content
        self.assertIn("Raft Leader Election", prompt_sent)
        self.assertIn("Election timeout ranges 150-300ms.", prompt_sent)
        self.assertIn("Consensus & Replication", prompt_sent)
        self.assertIn("Distributed Systems", prompt_sent)

        # Calling again with regenerate=False returns saved flashcards with ZERO extra AI calls.
        cards_reused = self.rev_gen_service.generate_flashcards(
            1, "topic", t1_id, flashcard_count=2
        )
        self.assertEqual([c.id for c in cards_reused], [c.id for c in cards_1])
        self.assertEqual(len(self.mock_provider.recorded_calls), 1)

        # Calling with regenerate=True replaces flashcards cleanly.
        self.mock_provider.enqueue_response(
            _flashcards_json(
                [
                    ("Regenerated Q1", "Regenerated A1", None),
                    ("Regenerated Q2", "Regenerated A2", None),
                ]
            )
        )
        cards_regen = self.rev_gen_service.generate_flashcards(
            1, "topic", t1_id, flashcard_count=2, regenerate=True
        )
        self.assertEqual([c.front for c in cards_regen], ["Regenerated Q1", "Regenerated Q2"])
        self.assertTrue(all(c.topic_id == t1_id for c in cards_regen))
        self.assertEqual(len(self.rev_gen_service.get_flashcards(1, "topic", t1_id)), 2)

        # 2. Section flashcards: sanitize unknown topic_id from AI safely, keep valid topic_ids.
        self.mock_provider.enqueue_response(
            _flashcards_json(
                [
                    ("What RPC replicates logs?", "AppendEntries RPC.", t2_id),
                    ("How are split votes prevented?", "Randomized timeouts.", 999999),
                ]
            )
        )
        sec_cards = self.rev_gen_service.generate_flashcards(
            1, "section", section_id, flashcard_count=2
        )
        self.assertEqual([c.topic_id for c in sec_cards], [t2_id, None])

    def test_generate_reuse_regenerate_and_attempt_short_revision_quiz(self) -> None:
        _, section_id, topic_ids = self._create_completed_target(
            topics=[
                ("MVCC in PostgreSQL", ["Writers never block readers; tuple versions track xmin/xmax."])
            ]
        )
        topic_id = topic_ids[0]

        self.mock_provider.enqueue_response(
            _quiz_json(
                "MVCC Quick Revision",
                [
                    ("Which fields track row tuple visibility?", "Tuple Versioning"),
                    ("Do writers block readers under MVCC?", "Concurrency Control"),
                ],
            )
        )
        quiz = self.rev_gen_service.generate_revision_quiz(
            1, "section", section_id, question_count=2, difficulty="medium"
        )
        self.assertEqual(quiz.title, "MVCC Quick Revision")
        self.assertEqual(quiz.total_questions, 2)
        self.assertEqual(quiz.topic_id, topic_id)
        self.assertEqual(len(self.mock_provider.recorded_calls), 1)

        # Persisted quiz is reused cleanly without calling AI again.
        reused = self.rev_gen_service.generate_revision_quiz(
            1, "section", section_id, question_count=2
        )
        self.assertEqual(reused.id, quiz.id)
        self.assertEqual(len(self.mock_provider.recorded_calls), 1)
        fetched = self.rev_gen_service.get_revision_quiz(1, "section", section_id)
        assert fetched is not None
        self.assertEqual(fetched.id, quiz.id)

        # Existing AssessmentService attempt/grading works seamlessly on the revision quiz.
        attempt = self.assessment_service.start_attempt(quiz.id or 0, user_id=1)
        graded, _ = self.assessment_service.submit_attempt(
            attempt.id or 0,
            user_id=1,
            answers=[(q.id or 0, 0) for q in quiz.questions],
        )
        self.assertTrue(graded.passed)
        self.assertEqual(graded.percentage, 100.0)

        # Regenerating creates a new quiz and updates schedule pointer without breaking prior attempt.
        self.mock_provider.enqueue_response(
            _quiz_json("MVCC Refresher v2", [("What does vacuum clean?", "Dead Tuples")])
        )
        regen_quiz = self.rev_gen_service.generate_revision_quiz(
            1, "section", section_id, question_count=1, regenerate=True
        )
        self.assertNotEqual(regen_quiz.id, quiz.id)
        old_attempt_reloaded, _ = self.assessment_service.get_attempt_result(attempt.id or 0, 1)
        self.assertEqual(old_attempt_reloaded.score, 2)

    def test_topic_first_priority_and_insufficient_or_invalid_handling(self) -> None:
        # Conflicting topic inside Clean Architecture journey: prompt puts Topic as Primary Subject.
        _, _, batman_ids = self._create_completed_target(
            journey_title="Clean Architecture",
            journey_desc="SOLID principles and clean boundaries",
            section_title="Domain Design",
            topics=[("Batman", [])],
        )
        batman_id = batman_ids[0]

        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "insufficient_context",
                    "message": "Topic 'Batman' conflicts with 'Clean Architecture' and has no notes.",
                }
            )
        )
        with self.assertRaises(InsufficientTopicContextError):
            self.rev_gen_service.generate_flashcards(1, "topic", batman_id, flashcard_count=2)

        prompt_sys = self.mock_provider.recorded_calls[0]["messages"][0].content
        prompt_usr = self.mock_provider.recorded_calls[0]["messages"][1].content
        self.assertIn("NEVER override", prompt_sys)
        self.assertIn("Topic Title: Batman", prompt_usr)

        # Minimal placeholder topic without notes fails before calling AI.
        _, _, placeholder_ids = self._create_completed_target(
            topics=[("Chapter 1", [])],
        )
        calls_before = len(self.mock_provider.recorded_calls)
        with self.assertRaises(InsufficientTopicContextError):
            self.rev_gen_service.generate_revision_quiz(1, "topic", placeholder_ids[0], question_count=2)
        self.assertEqual(len(self.mock_provider.recorded_calls), calls_before)

        # Invalid / malformed AI output (duplicate flashcard fronts or <4 MCQ options) fails safely
        # without wiping previously valid flashcards.
        _, _, valid_ids = self._create_completed_target(
            topics=[("Indexing", ["B-Trees speed up range scans."])]
        )
        valid_id = valid_ids[0]
        self.mock_provider.enqueue_response(
            _flashcards_json([("Front 1", "Back 1", valid_id)])
        )
        original = self.rev_gen_service.generate_flashcards(1, "topic", valid_id, flashcard_count=1)
        self.mock_provider.enqueue_response(
            _flashcards_json([("Same", "A", valid_id), ("same", "B", valid_id)])
        )
        with self.assertRaises(InvalidRevisionDataError):
            self.rev_gen_service.generate_flashcards(
                1, "topic", valid_id, flashcard_count=2, regenerate=True
            )
        # Original persisted flashcard remains intact!
        self.assertEqual(
            [c.front for c in self.rev_gen_service.get_flashcards(1, "topic", valid_id)],
            [original[0].front],
        )

        # Invalid MCQ (<4 options) rejected by structured output validation.
        self.mock_provider.enqueue_response(
            json.dumps(
                {
                    "status": "ok",
                    "title": "Bad Quiz",
                    "questions": [
                        {
                            "prompt": "Q?",
                            "options": ["Only", "Two"],
                            "correct_option_index": 0,
                            "explanation": "Exp",
                            "tested_concept": "Concept",
                            "difficulty": "easy",
                        }
                    ],
                }
            )
        )
        with self.assertRaises(InvalidAssessmentDataError):
            self.rev_gen_service.generate_revision_quiz(1, "topic", valid_id, question_count=1)

    def test_ownership_and_uncompleted_target_guards(self) -> None:
        journey = self.journey_service.create_journey("Security", "", user_id=1)
        section = self.section_service.create_section(journey.id or 1, "TLS", user_id=1)
        uncompleted = self.topic_service.create_topic(section.id or 1, "Handshakes", user_id=1)
        assert uncompleted.id is not None

        with self.assertRaises(InvalidRevisionDataError):
            self.rev_gen_service.generate_flashcards(1, "topic", uncompleted.id, flashcard_count=1)

        with self.assertRaises(AccessDeniedError):
            self.rev_gen_service.generate_flashcards(2, "topic", uncompleted.id, flashcard_count=1)

    def test_roadmap_module_without_notes_receives_rich_curriculum_context(self) -> None:
        journey = self.journey_service.create_journey(
            "AI Engineer Roadmap",
            "Build and evaluate production LLM applications.",
            user_id=1,
            goals=["Ship reliable LLM workflows"],
            target_skills=["Token budgeting", "Streaming"],
        )
        assert journey.id is not None
        section = self.section_service.create_section(
            journey.id,
            "Weeks 3-4",
            user_id=1,
            duration="2 weeks",
            why_it_matters="Understand LLM token mechanics before building multi-step agents.",
            learning_objectives=["Temperature and model parameters"],
        )
        assert section.id is not None
        self.topic_service.create_topic(
            section.id,
            "Tokens and tokenization",
            user_id=1,
            item_type="module",
            description="Subword chunking and context windows",
        )
        cost_mod = self.topic_service.create_topic(
            section.id,
            "Cost management",
            user_id=1,
            item_type="module",
            description="Estimate and control token usage",
        )
        assert cost_mod.id is not None
        self.learning_objective_service.create_objective(
            cost_mod.id,
            "Compare cached vs uncached input token cost",
            user_id=1,
        )
        self.topic_service.set_topic_completion(cost_mod.id, True, user_id=1)

        self.mock_provider.enqueue_response(
            _flashcards_json(
                [("How do cached prompts cut LLM cost?", "Reduced per-token input rate.", cost_mod.id)]
            )
        )
        cards = self.rev_gen_service.generate_flashcards(
            1, "topic", cost_mod.id, flashcard_count=1
        )
        self.assertEqual(len(cards), 1)
        flashcard_prompt = self.mock_provider.recorded_calls[0]["messages"][1].content
        self.assertIn("Topic Description: Estimate and control token usage", flashcard_prompt)
        self.assertIn("Compare cached vs uncached input token cost", flashcard_prompt)
        self.assertIn("Why This Section Matters: Understand LLM token mechanics", flashcard_prompt)
        self.assertIn("Other Items in Same Section", flashcard_prompt)
        self.assertIn("Tokens and tokenization", flashcard_prompt)
        self.assertIn("Journey Goals: Ship reliable LLM workflows", flashcard_prompt)

        self.mock_provider.enqueue_response(
            _quiz_json("Cost Management Revision Quiz", [("Token Cost Control", "Token Budgeting")])
        )
        quiz = self.rev_gen_service.generate_revision_quiz(
            1, "topic", cost_mod.id, question_count=1
        )
        self.assertEqual(quiz.title, "Cost Management Revision Quiz")
        quiz_prompt = self.mock_provider.recorded_calls[1]["messages"][1].content
        self.assertIn("Topic Description: Estimate and control token usage", quiz_prompt)


if __name__ == "__main__":
    unittest.main()
