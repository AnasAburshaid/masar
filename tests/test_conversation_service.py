"""Unit tests for ConversationService."""

import unittest
from typing import Any

from masar.application.services.ai_service import AIService
from masar.application.services.conversation_service import ConversationService
from masar.application.services.journey_service import JourneyService
from masar.application.services.note_service import NoteService
from masar.application.services.progress_service import ProgressService
from masar.application.services.section_service import SectionService
from masar.application.services.tool_registry import ServicesBundle
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions.base import EmptyFieldError, InvalidIdError
from masar.domain.exceptions.conversation import (
    ConversationAccessDeniedError,
    ConversationNotFoundError,
)
from masar.infrastructure.ai.mock_provider import MockAIProvider
from masar.infrastructure.repositories.in_memory.conversation_repository import (
    InMemoryConversationRepository,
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


class TestConversationService(unittest.TestCase):
    """Test suite for ConversationService orchestration and ownership validation."""

    def setUp(self) -> None:
        self.repo = InMemoryConversationRepository()
        self.mock_ai = MockAIProvider(
            default_response="Here is a structured learning plan.",
            default_model="mock-chat-model",
        )
        self.ai_service = AIService(ai_provider=self.mock_ai)
        self.service = ConversationService(
            conversation_repository=self.repo,
            ai_service=self.ai_service,
        )

    def test_create_conversation_default_title(self) -> None:
        conv = self.service.create_conversation(user_id=1)
        self.assertEqual(conv.user_id, 1)
        self.assertEqual(conv.title, "New Conversation")
        self.assertIsNotNone(conv.id)

    def test_create_conversation_custom_title(self) -> None:
        conv = self.service.create_conversation(user_id=1, title="Python Architecture")
        self.assertEqual(conv.title, "Python Architecture")

    def test_create_conversation_invalid_user_id(self) -> None:
        with self.assertRaises(InvalidIdError):
            self.service.create_conversation(user_id=0)

    def test_list_conversations_user_isolation(self) -> None:
        self.service.create_conversation(user_id=1, title="User 1 Conv A")
        self.service.create_conversation(user_id=1, title="User 1 Conv B")
        self.service.create_conversation(user_id=2, title="User 2 Conv")

        user1_convs = self.service.list_conversations(user_id=1)
        user2_convs = self.service.list_conversations(user_id=2)

        self.assertEqual(len(user1_convs), 2)
        self.assertEqual(len(user2_convs), 1)
        self.assertEqual(user2_convs[0].title, "User 2 Conv")

    def test_get_conversation_success(self) -> None:
        created = self.service.create_conversation(user_id=1, title="FastAPI Deep Dive")
        conv, messages = self.service.get_conversation(
            conversation_id=created.id or 1, user_id=1
        )
        self.assertEqual(conv.id, created.id)
        self.assertEqual(len(messages), 0)

    def test_get_conversation_not_found(self) -> None:
        with self.assertRaises(ConversationNotFoundError):
            self.service.get_conversation(conversation_id=999, user_id=1)

    def test_get_conversation_access_denied(self) -> None:
        created = self.service.create_conversation(user_id=1, title="Private Chat")
        with self.assertRaises(ConversationAccessDeniedError):
            self.service.get_conversation(
                conversation_id=created.id or 1, user_id=2
            )

    def test_update_title_success(self) -> None:
        conv = self.service.create_conversation(user_id=1)
        updated = self.service.update_title(
            conversation_id=conv.id or 1, user_id=1, title="Renamed Thread"
        )
        self.assertEqual(updated.title, "Renamed Thread")

    def test_delete_conversation_success(self) -> None:
        conv = self.service.create_conversation(user_id=1)
        deleted = self.service.delete_conversation(
            conversation_id=conv.id or 1, user_id=1
        )
        self.assertTrue(deleted)

        with self.assertRaises(ConversationNotFoundError):
            self.service.get_conversation(conversation_id=conv.id or 1, user_id=1)

    def test_send_message_multi_turn_and_auto_title(self) -> None:
        conv = self.service.create_conversation(user_id=1)
        self.mock_ai.enqueue_response("FastAPI provides dependency injection.")

        user_msg, assistant_msg, proposal = self.service.send_message(
            conversation_id=conv.id or 1,
            user_id=1,
            content="How does FastAPI dependency injection work?",
        )
        self.assertIsNone(proposal)

        self.assertEqual(user_msg.role, "user")
        self.assertEqual(
            user_msg.content, "How does FastAPI dependency injection work?"
        )
        self.assertEqual(assistant_msg.role, "assistant")
        self.assertEqual(
            assistant_msg.content, "FastAPI provides dependency injection."
        )

        # Verify auto-generated title
        reloaded_conv, messages = self.service.get_conversation(
            conversation_id=conv.id or 1, user_id=1
        )
        self.assertIn("FastAPI dependency injection", reloaded_conv.title)
        self.assertEqual(len(messages), 2)

        # Send second message (multi-turn verification)
        self.mock_ai.enqueue_response("You use the Depends() decorator.")
        user_msg2, assistant_msg2, proposal2 = self.service.send_message(
            conversation_id=conv.id or 1,
            user_id=1,
            content="What decorator is used?",
        )
        self.assertIsNone(proposal2)

        self.assertEqual(user_msg2.content, "What decorator is used?")
        self.assertEqual(
            assistant_msg2.content, "You use the Depends() decorator."
        )

        _, all_msgs = self.service.get_conversation(
            conversation_id=conv.id or 1, user_id=1
        )
        self.assertEqual(len(all_msgs), 4)

        # Verify mock AI recorded multi-turn call
        last_call = self.mock_ai.recorded_calls[-1]
        self.assertEqual(last_call["type"], "chat")
        # System prompt + 2 prior messages + 1 new user message = 4 messages in history + 1 assistant from turn 1 = 5
        self.assertGreaterEqual(len(last_call["messages"]), 4)

    def test_send_message_empty_content_fails(self) -> None:
        conv = self.service.create_conversation(user_id=1)
        with self.assertRaises(EmptyFieldError):
            self.service.send_message(
                conversation_id=conv.id or 1, user_id=1, content="   "
            )

    def test_extract_action_proposal_cleans_content_completely(self) -> None:
        content_with_json = (
            "I have designed a comprehensive 12-week roadmap for you!\n\n"
            "### Learning Phases\n"
            "- Phase 1: Core Networking\n"
            "- Phase 2: Consensus\n\n"
            "```proposal\n"
            "{\n"
            '  "action_proposal": {\n'
            '    "title": "Distributed Systems Roadmap",\n'
            '    "actions": [\n'
            '      {\n'
            '        "tool": "create_journey",\n'
            '        "description": "Create Distributed Systems journey",\n'
            '        "parameters": {"title": "Distributed Systems", "description": "12-week deep dive"}\n'
            '      },\n'
            '      {\n'
            '        "tool": "create_section",\n'
            '        "description": "Foundations section",\n'
            '        "parameters": {"journey_id": "$0.id", "title": "Foundations"}\n'
            '      }\n'
            '    ]\n'
            '  }\n'
            "}\n"
            "```"
        )
        cleaned, proposal = self.service._extract_action_proposal(content_with_json)
        self.assertIsNotNone(proposal)
        self.assertEqual(proposal["title"], "Distributed Systems Roadmap")
        self.assertEqual(len(proposal["actions"]), 2)
        # Ensure all raw JSON and fences are removed from conversational text
        self.assertNotIn("```proposal", cleaned)
        self.assertNotIn("action_proposal", cleaned)
        self.assertNotIn("create_journey", cleaned)
        self.assertIn("I have designed a comprehensive 12-week roadmap for you!", cleaned)
        self.assertIn("### Learning Phases", cleaned)

    def test_learning_planner_context_building(self) -> None:
        journey_repo = InMemoryJourneyRepository()
        section_repo = InMemorySectionRepository()
        topic_repo = InMemoryTopicRepository()
        note_repo = InMemoryNoteRepository()

        journey_svc = JourneyService(journey_repo, section_repo, topic_repo, note_repo)
        section_svc = SectionService(section_repo, journey_repo, topic_repo, note_repo)
        topic_svc = TopicService(topic_repo, section_repo, note_repo, journey_repo)
        note_svc = NoteService(note_repo, topic_repo, section_repo, journey_repo)
        progress_svc = ProgressService(journey_repo, section_repo, topic_repo)

        bundle = ServicesBundle(
            journey_service=journey_svc,
            section_service=section_svc,
            topic_service=topic_svc,
            note_service=note_svc,
            progress_service=progress_svc,
        )

        service_with_bundle = ConversationService(
            conversation_repository=self.repo,
            ai_service=self.ai_service,
            services_bundle=bundle,
        )

        # 1. When user has no journeys
        empty_ctx = service_with_bundle._build_user_context(user_id=10)
        self.assertIn("no existing learning journeys", empty_ctx)

        # 2. Populate journeys, sections, topics
        j = journey_svc.create_journey(title="Python Systems", description="Core Python", user_id=10)
        s = section_svc.create_section(journey_id=j.id or 1, title="Advanced Concurrency", user_id=10)
        topic_svc.create_topic(section_id=s.id or 1, title="asyncio Internals", user_id=10)

        populated_ctx = service_with_bundle._build_user_context(user_id=10)
        self.assertIn("Python Systems", populated_ctx)
        self.assertIn("Advanced Concurrency", populated_ctx)
        self.assertIn("asyncio Internals", populated_ctx)
        self.assertIn(f"Journey #{j.id}", populated_ctx)
        self.assertIn(f"Section #{s.id}", populated_ctx)

    def test_build_user_context_injects_profile_and_docs_with_no_journeys(self) -> None:
        from masar.application.services.conversation_service import DEFAULT_SYSTEM_PROMPT
        from masar.domain.models.document import Document
        from masar.domain.models.profile import ProfileItem
        from masar.infrastructure.repositories.in_memory.document_repository import (
            InMemoryDocumentRepository,
        )
        from masar.infrastructure.repositories.in_memory.profile_repository import (
            InMemoryProfileRepository,
        )

        profile_repo = InMemoryProfileRepository()
        profile_repo.update_bio(15, "Backend developer building SaaS APIs.")
        profile_repo.add_item(
            ProfileItem(
                user_id=15,
                category="project",
                name="Analytics Pipeline",
                description="Built event ingestion service",
                duration="3 weeks",
                tools_used=["Python", "Kafka"],
                is_confirmed=True,
            )
        )
        doc_repo = InMemoryDocumentRepository()
        doc_repo.add(
            Document(
                user_id=15,
                filename="cv_2026.pdf",
                file_type="pdf",
                file_size_bytes=512,
                extracted_text="Backend experience",
                summary="3 years backend engineering",
            )
        )

        bundle = ServicesBundle(
            journey_service=JourneyService(repository=InMemoryJourneyRepository()),
            section_service=SectionService(
                section_repository=InMemorySectionRepository(),
                journey_repository=InMemoryJourneyRepository(),
            ),
            topic_service=TopicService(
                topic_repository=InMemoryTopicRepository(),
                section_repository=InMemorySectionRepository(),
                journey_repository=InMemoryJourneyRepository(),
            ),
            note_service=NoteService(
                note_repository=InMemoryNoteRepository(),
                topic_repository=InMemoryTopicRepository(),
                section_repository=InMemorySectionRepository(),
                journey_repository=InMemoryJourneyRepository(),
            ),
            progress_service=ProgressService(
                journey_repository=InMemoryJourneyRepository(),
                section_repository=InMemorySectionRepository(),
                topic_repository=InMemoryTopicRepository(),
            ),
        )

        svc = ConversationService(
            conversation_repository=self.repo,
            ai_service=self.ai_service,
            services_bundle=bundle,
            profile_repository=profile_repo,
            document_repository=doc_repo,
        )
        ctx = svc._build_user_context(user_id=15)
        self.assertIn("no existing learning journeys", ctx)
        self.assertIn("Backend developer building SaaS APIs.", ctx)
        self.assertIn("Analytics Pipeline", ctx)
        self.assertIn("duration: 3 weeks", ctx)
        self.assertIn("tools: Python, Kafka", ctx)
        self.assertIn("cv_2026.pdf", ctx)
        self.assertIn("academic", DEFAULT_SYSTEM_PROMPT.lower())
        self.assertIn("planning_questions", DEFAULT_SYSTEM_PROMPT.lower())
        self.assertIn("hours per day", DEFAULT_SYSTEM_PROMPT.lower())

    def test_send_message_detailed_extracts_planning_questions_with_five_options(self) -> None:
        conv = self.service.create_conversation(user_id=1, title="Backend Roadmap")
        self.mock_ai.enqueue_response(
            "Let me ask a few quick questions to personalize your roadmap.\n\n"
            "```json\n"
            "{\n"
            '  "planning_questions": {\n'
            '    "title": "Tailor Your Backend Plan",\n'
            '    "description": "Quick preferences before I create the roadmap.",\n'
            '    "questions": [\n'
            "      {\n"
            '        "id": "q1",\n'
            '        "question": "How many hours per week can you commit?",\n'
            '        "options": ["2-4 hours", "5-8 hours", "9-12 hours", "15+ hours"]\n'
            "      },\n"
            "      {\n"
            '        "id": "q2",\n'
            '        "question": "What is your main goal?",\n'
            '        "options": ["Junior job", "Production API", "System design", "Interview prep", "Other"]\n'
            "      }\n"
            "    ]\n"
            "  }\n"
            "}\n"
            "```"
        )

        _, assistant_msg, proposal, planning_quiz = self.service.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=1,
            content="Help me plan a backend learning roadmap.",
        )

        self.assertIsNone(proposal)
        self.assertNotIn("planning_questions", assistant_msg.content)
        self.assertIn("quick questions", assistant_msg.content.lower())
        self.assertIsNotNone(planning_quiz)
        assert planning_quiz is not None
        self.assertEqual(planning_quiz["title"], "Tailor Your Backend Plan")
        self.assertEqual(len(planning_quiz["questions"]), 2)
        for q in planning_quiz["questions"]:
            self.assertEqual(len(q["options"]), 5)
            self.assertEqual(q["options"][-1], "Other")
            self.assertTrue(q["allows_other"])

    def test_json_storage_persists_conversations_and_proposals_per_user_across_restarts(self) -> None:
        from pathlib import Path
        import tempfile
        from masar.container import build_action_service, build_conversation_service

        with tempfile.TemporaryDirectory() as tmpdir:
            data_path = Path(tmpdir) / "masar_test_data.json"
            self.mock_ai.enqueue_response(
                "Here is a proposed roadmap.\n"
                "```proposal\n"
                '{"action_proposal": {"title": "Python Plan", "actions": [{"tool": "create_journey", "description": "Create journey", "parameters": {"title": "Python Mastery", "description": "8 weeks"}, "is_destructive": false}]}}\n'
                "```"
            )

            # First server boot writes conversations, messages, and proposals to JSON
            svc1 = build_conversation_service(
                storage_type="json",
                data_file=data_path,
                ai_service=self.ai_service,
            )
            conv_user1 = svc1.create_conversation(user_id=101, title="Backend Architecture")
            svc1.send_message(
                conversation_id=conv_user1.id or 1,
                user_id=101,
                content="Build me a Python roadmap",
            )
            conv_user2 = svc1.create_conversation(user_id=202, title="Frontend UI")

            # Simulated server restart creates fresh services pointing at the same JSON file
            action_svc2 = build_action_service(storage_type="json", data_file=data_path)
            svc2 = build_conversation_service(
                storage_type="json",
                data_file=data_path,
                ai_service=self.ai_service,
                action_service=action_svc2,
            )

            reloaded_u1 = svc2.list_conversations(user_id=101)
            reloaded_u2 = svc2.list_conversations(user_id=202)
            self.assertEqual(len(reloaded_u1), 1)
            self.assertEqual(reloaded_u1[0].id, conv_user1.id)
            self.assertEqual(len(reloaded_u2), 1)
            self.assertEqual(reloaded_u2[0].title, conv_user2.title)

            _, msgs = svc2.get_conversation(conv_user1.id or 1, user_id=101)
            self.assertEqual(len(msgs), 2)
            self.assertEqual(msgs[0].content, "Build me a Python roadmap")

            proposals = action_svc2.list_proposals(conv_user1.id or 1, user_id=101)
            self.assertEqual(len(proposals), 1)
            self.assertEqual(proposals[0].title, "Python Plan")

            # Deleting conversation cascades cleanly across JSON collections
            self.assertTrue(svc2.delete_conversation(conv_user1.id or 1, user_id=101))
            self.assertEqual(svc2.list_conversations(user_id=101), [])
            self.assertEqual(len(svc2.list_conversations(user_id=202)), 1)

    def test_send_message_auto_titles_new_chat_and_leaves_no_orphan_on_failure(self) -> None:
        from masar.domain.exceptions.ai import AITimeoutError

        conv = self.service.create_conversation(user_id=1, title="New Chat")
        conv_id = conv.id or 1

        # Simulate AI timeout — user message must NOT be persisted as an orphan
        self.mock_ai.set_error(AITimeoutError("Simulated timeout"))
        with self.assertRaises(AITimeoutError):
            self.service.send_message_detailed(
                conversation_id=conv_id,
                user_id=1,
                content="Explain PostgreSQL MVCC internals clearly",
            )

        reloaded_conv, msgs_after_fail = self.service.get_conversation(conv_id, user_id=1)
        self.assertEqual(len(msgs_after_fail), 0)
        self.assertEqual(reloaded_conv.title, "New Chat")

        # Now AI succeeds -> user + assistant messages persisted and "New Chat" renamed
        self.mock_ai.reset()
        self.mock_ai.enqueue_response("MVCC maintains snapshot visibility per transaction.")
        self.service.send_message_detailed(
            conversation_id=conv_id,
            user_id=1,
            content="Explain PostgreSQL MVCC internals clearly",
        )
        updated_conv, msgs_after_ok = self.service.get_conversation(conv_id, user_id=1)
        self.assertEqual(len(msgs_after_ok), 2)
        self.assertIn("Explain PostgreSQL MVCC internals", updated_conv.title)

    def test_proposal_only_reply_gets_fallback_assistant_text_and_orders_after_assistant_msg(self) -> None:
        from masar.application.services.action_service import ActionService
        from masar.application.services.tool_registry import ToolRegistry
        from masar.infrastructure.repositories.in_memory.action_proposal_repository import (
            InMemoryActionProposalRepository,
        )
        from masar.infrastructure.repositories.in_memory.profile_repository import (
            InMemoryProfileRepository,
        )

        j_repo = InMemoryJourneyRepository()
        s_repo = InMemorySectionRepository()
        t_repo = InMemoryTopicRepository()
        n_repo = InMemoryNoteRepository()
        p_repo = InMemoryProfileRepository()
        bundle = ServicesBundle(
            journey_service=JourneyService(j_repo, s_repo, t_repo, n_repo),
            section_service=SectionService(s_repo, j_repo, t_repo, n_repo),
            topic_service=TopicService(t_repo, s_repo, n_repo, j_repo),
            note_service=NoteService(n_repo, t_repo, s_repo, j_repo),
            progress_service=ProgressService(j_repo, s_repo, t_repo),
            profile_service=None,
        )
        action_svc = ActionService(
            proposal_repository=InMemoryActionProposalRepository(),
            tool_registry=ToolRegistry(),
            services_bundle=bundle,
        )
        svc = ConversationService(
            conversation_repository=self.repo,
            ai_service=self.ai_service,
            action_service=action_svc,
        )

        conv = svc.create_conversation(user_id=1, title="New Chat")
        self.mock_ai.enqueue_response(
            '{"action_proposal": {"title": "Go Sprint", "actions": [{"tool": "create_journey", "description": "Create Go journey", "parameters": {"title": "Go Backend", "description": "Focus on concurrency"}, "is_destructive": false}]}}'
        )
        _, assistant_msg, proposal, _ = svc.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=1,
            content="Create a Go roadmap",
        )
        self.assertTrue(len(assistant_msg.content) > 0)
        self.assertIsNotNone(proposal)
        assert proposal is not None
        self.assertGreaterEqual(proposal.created_at, assistant_msg.created_at)

    def test_build_user_context_deduplicates_profile_items_and_bounds_inferred(self) -> None:
        from masar.domain.models.profile import ProfileItem
        from masar.infrastructure.repositories.in_memory.profile_repository import (
            InMemoryProfileRepository,
        )

        profile_repo = InMemoryProfileRepository()
        profile_repo.add_item(
            ProfileItem(user_id=22, category="skill", name="Python", description="Basic", is_confirmed=True)
        )
        profile_repo.add_item(
            ProfileItem(
                user_id=22,
                category="skill",
                name="python",
                description="Built data pipelines with pandas and asyncio",
                tools_used=["pandas", "asyncio"],
                is_confirmed=True,
            )
        )
        for idx in range(16):
            profile_repo.add_item(
                ProfileItem(
                    user_id=22,
                    category="skill",
                    name=f"InferredSkill{idx}",
                    description="Long redundant inferred description " * 5,
                    is_confirmed=False,
                )
            )

        svc = ConversationService(
            conversation_repository=self.repo,
            ai_service=self.ai_service,
            profile_repository=profile_repo,
        )
        ctx = svc._build_user_context(user_id=22)
        # Confirmed duplicate collapsed keeping the richer entry
        self.assertEqual(ctx.lower().count("python (skill)"), 1)
        self.assertIn("pandas", ctx)
        # Unconfirmed inferred item names & descriptions must NOT leak into verified AI facts
        self.assertIn("16 pending item(s) awaiting user confirmation", ctx)
        self.assertNotIn("InferredSkill0", ctx)
        self.assertNotIn("Long redundant inferred description", ctx)

    def test_send_message_detailed_synthesizes_roadmap_proposal_when_ai_defers_after_answers(self) -> None:
        from masar.application.services.action_service import ActionService
        from masar.application.services.tool_registry import ToolRegistry
        from masar.infrastructure.repositories.in_memory.action_proposal_repository import (
            InMemoryActionProposalRepository,
        )

        j_repo = InMemoryJourneyRepository()
        s_repo = InMemorySectionRepository()
        t_repo = InMemoryTopicRepository()
        n_repo = InMemoryNoteRepository()
        bundle = ServicesBundle(
            journey_service=JourneyService(j_repo, s_repo, t_repo, n_repo),
            section_service=SectionService(s_repo, j_repo, t_repo, n_repo),
            topic_service=TopicService(t_repo, s_repo, n_repo, j_repo),
            note_service=NoteService(n_repo, t_repo, s_repo, j_repo),
            progress_service=ProgressService(j_repo, s_repo, t_repo),
        )
        action_svc = ActionService(
            proposal_repository=InMemoryActionProposalRepository(),
            tool_registry=ToolRegistry(),
            services_bundle=bundle,
        )
        svc = ConversationService(
            conversation_repository=self.repo,
            ai_service=self.ai_service,
            action_service=action_svc,
            services_bundle=bundle,
        )

        conv = svc.create_conversation(user_id=1, title="AI Roadmap")
        # 1st AI response mimics the deferred Conversation #8 failure mode
        self.mock_ai.enqueue_response(
            "Here is your tailored AI Engineering sprint based on your Python and SQL background.\n\n"
            "Ready to generate your journey?\n"
            "Shall I proceed? If yes, I'll generate it immediately inside a `proposal` block."
        )
        # 2nd AI response is the automatic focused synthesis call
        self.mock_ai.enqueue_response(
            "```proposal\n"
            '{"action_proposal": {"title": "AI Engineering Roadmap", "actions": [{"tool": "create_journey", "description": "Create tailored AI Engineering roadmap", "parameters": {"title": "AI Engineering Sprint", "description": "12-week LLM engineering roadmap", "sections": [{"title": "Phase 1: LLM Foundations", "topics": [{"title": "Prompt Engineering & APIs", "item_type": "module"}]}]}, "is_destructive": false}]}}\n'
            "```"
        )

        _, assistant_msg, proposal, planning_quiz = svc.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=1,
            content="Here are my answers to your planning questions:\n1. 3-4 hours/day\n2. 3 months",
        )

        self.assertIsNone(planning_quiz)
        self.assertIsNotNone(proposal)
        assert proposal is not None
        self.assertEqual(proposal.title, "AI Engineering Roadmap")
        self.assertNotIn("Shall I proceed?", assistant_msg.content)

        # Verify approving the synthesized proposal actually creates the Journey + Section + Topic
        approved, _ = action_svc.approve_and_execute_proposal(proposal.id or 1, user_id=1)
        self.assertEqual(approved.status, "executed")
        created_journeys = bundle.journey_service.list_journeys(user_id=1)
        self.assertEqual(len(created_journeys), 1)
        self.assertEqual(created_journeys[0].title, "AI Engineering Sprint")

    def test_unconfirmed_and_missing_profile_info_handled_honestly(self) -> None:
        from masar.application.services._document_planning import analyze_document_for_planning
        from masar.domain.models.document import Document
        from masar.domain.models.profile import ProfileItem
        from masar.infrastructure.repositories.in_memory.profile_repository import (
            InMemoryProfileRepository,
        )

        profile_repo = InMemoryProfileRepository()
        # Only unconfirmed guesses exist (no verified certificates, skills, projects, or goals)
        profile_repo.add_item(
            ProfileItem(
                user_id=31,
                category="knowledge",
                name="Fake Unverified Certificate",
                is_confirmed=False,
            )
        )
        profile_repo.add_item(
            ProfileItem(
                user_id=31,
                category="goal",
                name="Entry-level Data Analyst",
                is_confirmed=False,
            )
        )

        svc = ConversationService(
            conversation_repository=self.repo,
            ai_service=self.ai_service,
            profile_repository=profile_repo,
        )
        ctx = svc._build_user_context(user_id=31)
        self.assertIn("None confirmed yet", ctx)
        self.assertNotIn("Fake Unverified Certificate", ctx)
        self.assertNotIn("Entry-level Data Analyst", ctx)
        self.assertIn("2 pending item(s) awaiting user confirmation", ctx)

        # Document planning also ignores unconfirmed profile goals
        resume_doc = Document(
            id=1,
            user_id=31,
            filename="resume.txt",
            file_type="text",
            file_size_bytes=64,
            extracted_text="Curriculum Vitae\nEducation: University Student\n",
        )
        analysis = analyze_document_for_planning(
            resume_doc, profile=profile_repo.get_profile(31)
        )
        self.assertIn("Target learning goal / career track", analysis.missing_or_ambiguous)

    def test_strict_multi_user_context_and_document_isolation(self) -> None:
        from masar.domain.models.document import Document
        from masar.domain.models.profile import ProfileItem
        from masar.infrastructure.repositories.in_memory.document_repository import (
            InMemoryDocumentRepository,
        )
        from masar.infrastructure.repositories.in_memory.profile_repository import (
            InMemoryProfileRepository,
        )

        j_repo = InMemoryJourneyRepository()
        s_repo = InMemorySectionRepository()
        t_repo = InMemoryTopicRepository()
        n_repo = InMemoryNoteRepository()
        bundle = ServicesBundle(
            journey_service=JourneyService(j_repo, s_repo, t_repo, n_repo),
            section_service=SectionService(s_repo, j_repo, t_repo, n_repo),
            topic_service=TopicService(t_repo, s_repo, n_repo, j_repo),
            note_service=NoteService(n_repo, t_repo, s_repo, j_repo),
            progress_service=ProgressService(j_repo, s_repo, t_repo),
        )
        profile_repo = InMemoryProfileRepository()
        doc_repo = InMemoryDocumentRepository()

        # User 101 private data
        bundle.journey_service.create_journey(
            title="Secret Quantum Journey", description="Private", user_id=101
        )
        profile_repo.update_bio(101, "Alice is a Quantum Researcher.")
        profile_repo.add_item(
            ProfileItem(
                user_id=101,
                category="knowledge",
                name="Google Data Analytics Certificate",
                is_confirmed=True,
            )
        )
        doc_a = doc_repo.add(
            Document(
                user_id=101,
                filename="alice_confidential.pdf",
                file_type="pdf",
                file_size_bytes=120,
                extracted_text="Alice confidential resume details",
                summary="Alice summary",
            )
        )

        # User 202 completely separate data
        bundle.journey_service.create_journey(
            title="Backend FastAPI Track", description="User B track", user_id=202
        )
        profile_repo.update_bio(202, "Bob builds REST APIs.")
        profile_repo.add_item(
            ProfileItem(user_id=202, category="skill", name="FastAPI", is_confirmed=True)
        )

        recorded_system_prompts: list[str] = []

        original_chat = self.mock_ai.chat

        def spying_chat(messages: list[Any], **kwargs: Any) -> Any:
            recorded_system_prompts.append(messages[0].content)
            return original_chat(messages, **kwargs)

        self.mock_ai.chat = spying_chat  # type: ignore[method-assign]

        svc = ConversationService(
            conversation_repository=self.repo,
            ai_service=self.ai_service,
            services_bundle=bundle,
            profile_repository=profile_repo,
            document_repository=doc_repo,
        )

        conv_b = svc.create_conversation(user_id=202, title="Bob Chat")
        self.mock_ai.enqueue_response("Tailored Backend guidance using your confirmed FastAPI skill.")
        svc.send_message_detailed(
            conversation_id=conv_b.id or 1,
            user_id=202,
            content="Help me plan my next steps.",
            document_id=doc_a.id,  # Attempt cross-user document access
        )

        sys_prompt = recorded_system_prompts[-1]
        self.assertIn("FastAPI", sys_prompt)
        self.assertIn("Backend FastAPI Track", sys_prompt)
        self.assertNotIn("Alice", sys_prompt)
        self.assertNotIn("Secret Quantum Journey", sys_prompt)
        self.assertNotIn("Google Data Analytics Certificate", sys_prompt)
        self.assertNotIn("alice_confidential.pdf", sys_prompt)

    def test_conflicting_career_goal_and_broken_proposal_json_recovery(self) -> None:
        from masar.application.services.action_service import ActionService
        from masar.application.services.tool_registry import ToolRegistry
        from masar.domain.models.profile import ProfileItem
        from masar.infrastructure.repositories.in_memory.action_proposal_repository import (
            InMemoryActionProposalRepository,
        )
        from masar.infrastructure.repositories.in_memory.profile_repository import (
            InMemoryProfileRepository,
        )

        j_repo = InMemoryJourneyRepository()
        s_repo = InMemorySectionRepository()
        t_repo = InMemoryTopicRepository()
        n_repo = InMemoryNoteRepository()
        bundle = ServicesBundle(
            journey_service=JourneyService(j_repo, s_repo, t_repo, n_repo),
            section_service=SectionService(s_repo, j_repo, t_repo, n_repo),
            topic_service=TopicService(t_repo, s_repo, n_repo, j_repo),
            note_service=NoteService(n_repo, t_repo, s_repo, j_repo),
            progress_service=ProgressService(j_repo, s_repo, t_repo),
        )
        profile_repo = InMemoryProfileRepository()
        # User has confirmed Data Analyst goal & prior Data Analyst journey, plus transferable Python/SQL skills
        profile_repo.add_item(
            ProfileItem(
                user_id=6,
                category="goal",
                name="Entry-level Data Analyst",
                is_confirmed=True,
            )
        )
        profile_repo.add_item(
            ProfileItem(
                user_id=6,
                category="skill",
                name="Python",
                level="intermediate",
                is_confirmed=True,
            )
        )
        bundle.journey_service.create_journey(
            title="Data Analyst Foundations",
            description="Existing Data Analyst journey",
            user_id=6,
        )

        action_svc = ActionService(
            proposal_repository=InMemoryActionProposalRepository(),
            tool_registry=ToolRegistry(),
            services_bundle=bundle,
        )
        recorded_prompts: list[str] = []
        original_chat = self.mock_ai.chat

        def spying_chat(messages: list[Any], **kwargs: Any) -> Any:
            recorded_prompts.append(messages[0].content)
            return original_chat(messages, **kwargs)

        self.mock_ai.chat = spying_chat  # type: ignore[method-assign]

        svc = ConversationService(
            conversation_repository=self.repo,
            ai_service=self.ai_service,
            action_service=action_svc,
            services_bundle=bundle,
            profile_repository=profile_repo,
        )
        conv = svc.create_conversation(user_id=6, title="New Chat")

        # Turn 1: User sends generic planning prompt -> system prompt must prohibit assuming Data Analyst role
        self.mock_ai.enqueue_response(
            "I'd be happy to build your roadmap using your verified Python foundation. Quick questions first:\n\n"
            "```planning_questions\n"
            '{"planning_questions": {"title": "Your Roadmap Goals", "questions": [{"id": "career_goal", "question": "What target career goal would you like this roadmap to focus on?", "options": ["Backend Engineer", "Entry-level Data Analyst", "AI / ML Engineer", "Cloud Engineer", "Other"]}, {"id": "weekly_hours", "question": "How many hours per week can you study?", "options": ["4 hours/week", "8 hours/week", "12 hours/week", "16+ hours/week", "Other"]}]}}\n'
            "```"
        )
        _, _, prop1, pq1 = svc.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=6,
            content="Help me plan a personalized learning roadmap. Ask me a few quick questions about my goals, current experience, and how many hours per week I can study.",
        )
        self.assertIsNone(prop1)
        self.assertIsNotNone(pq1)
        assert pq1 is not None
        self.assertEqual(pq1["questions"][0]["id"], "career_goal")
        self.assertIn("NEVER auto-assume", recorded_prompts[-1])
        self.assertIn("STRICTLY OVERRIDE", recorded_prompts[-1])

        # Turn 2: User picks a conflicting goal (Backend Engineer) + 4 hours 3 months;
        # AI emits a proposal with missing schedule fields and the Conv #9 MSG 36 `]` typo!
        malformed_typo_proposal = (
            "Great! Since you want to pivot to Backend Engineering at 4 hours per week over 3 months, "
            "we will build on your verified Python skill.\n\n"
            "```proposal\n"
            "{\n"
            '  "action_proposal": {\n'
            '    "title": "Backend Engineer Roadmap (3 Months)",\n'
            '    "actions": [\n'
            "      {\n"
            '        "tool": "create_journey",\n'
            '        "description": "Backend roadmap aligned to 4 hours/week",\n'
            '        "parameters": {\n'
            '          "title": "Backend API Engineer Roadmap",\n'
            '          "description": "Focused 3-month backend engineering roadmap leveraging Python",\n'
            '          "goals": ["Build production REST APIs with FastAPI and SQL"],\n'
            '          "expected_outcomes": ["Deploy a tested backend API service"],\n'
            '          "target_skills": ["FastAPI", "PostgreSQL", "Docker"],\n'
            '          "sections": [\n'
            "            {\n"
            '              "title": "Phase 1: Backend Foundations (Weeks 1-6)",\n'
            '              "topics": [\n'
            '                {"title": "REST API Design with FastAPI", "item_type": "module", "note": "Build CRUD endpoints"}\n'
            "              ]\n"
            "            },\n"
            "            {\n"
            '              "title": "Phase 2: Database & Deployment (Weeks 7-12)",\n'
            '              "topics": [\n'
            '                {"title": "PostgreSQL Schema & Indexing", "item_type": "module", "note": "Model relational schema"]]\n'
            "            }\n"
            "          ]\n"
            "        },\n"
            '        "is_destructive": false\n'
            "      }\n"
            "    ]\n"
            "  }\n"
            "}\n"
            "```"
        )
        self.mock_ai.enqueue_response(malformed_typo_proposal)

        _, assistant_msg, prop2, _ = svc.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=6,
            content="Backend Engineer, 4 hours per week for 3 months",
        )
        self.assertNotIn("```proposal", assistant_msg.content)
        self.assertIsNotNone(prop2)
        assert prop2 is not None
        params = prop2.actions[0].parameters
        self.assertEqual(params["weekly_study_schedule"], "4 hours/week")
        self.assertEqual(params["estimated_duration"], "3 months")

        approved, _ = action_svc.approve_and_execute_proposal(prop2.id or 1, user_id=6)
        self.assertEqual(approved.status, "executed")
        journeys = bundle.journey_service.list_journeys(user_id=6)
        created = [j for j in journeys if j.title == "Backend API Engineer Roadmap"]
        self.assertEqual(len(created), 1)
        self.assertEqual(created[0].weekly_study_schedule, "4 hours/week")
        self.assertEqual(created[0].estimated_duration, "3 months")
        self.assertIn("FastAPI", created[0].target_skills)


if __name__ == "__main__":
    unittest.main()
