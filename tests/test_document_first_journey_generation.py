"""Tests for Document-First Journey Generation in ConversationService (PR #119 review)."""

from __future__ import annotations

import json
import unittest

from masar.application.services._document_planning import (
    READINESS_AMBIGUOUS,
    READINESS_MISSING,
    READINESS_READY,
    analyze_document_for_planning,
)
from masar.application.services.action_service import ActionService
from masar.application.services.ai_service import AIService
from masar.application.services.conversation_service import (
    DEFAULT_SYSTEM_PROMPT,
    ConversationService,
)
from masar.application.services.document_service import DocumentService
from masar.application.services.journey_generation_service import JourneyGenerationService
from masar.application.services.journey_service import JourneyService
from masar.application.services.journey_structure_service import JourneyStructureService
from masar.application.services.learning_objective_service import LearningObjectiveService
from masar.application.services.note_service import NoteService
from masar.application.services.progress_service import ProgressService
from masar.application.services.project_requirement_service import ProjectRequirementService
from masar.application.services.section_service import SectionService
from masar.application.services.tool_registry import ServicesBundle, ToolRegistry
from masar.application.services.topic_service import TopicService
from masar.domain.models.ai import AIResponse, ChatMessage
from masar.domain.models.document import Document
from masar.domain.models.profile import LearningProfile, ProfileItem
from masar.infrastructure.ai.mock_provider import MockAIProvider
from masar.infrastructure.repositories.in_memory.action_proposal_repository import (
    InMemoryActionProposalRepository,
)
from masar.infrastructure.repositories.in_memory.conversation_repository import (
    InMemoryConversationRepository,
)
from masar.infrastructure.repositories.in_memory.document_repository import (
    InMemoryDocumentRepository,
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
from masar.infrastructure.repositories.in_memory.profile_repository import (
    InMemoryProfileRepository,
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


class _RecordingMockProvider(MockAIProvider):
    """Mock provider that records the dialogue messages sent on every chat invocation."""

    def __init__(self) -> None:
        super().__init__()
        self.recorded_messages: list[list[tuple[str, str]]] = []

    def chat(
        self,
        messages: list[ChatMessage],
        *,
        model: str | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> AIResponse:
        self.recorded_messages.append([(m.role, m.content) for m in messages])
        return super().chat(
            messages,
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
        )


def _build_full_conversation_stack() -> tuple[
    ConversationService,
    ActionService,
    InMemoryDocumentRepository,
    InMemoryProfileRepository,
    ServicesBundle,
    _RecordingMockProvider,
]:
    j_repo = InMemoryJourneyRepository()
    s_repo = InMemorySectionRepository()
    t_repo = InMemoryTopicRepository()
    o_repo = InMemoryLearningObjectiveRepository()
    r_repo = InMemoryProjectRequirementRepository()
    n_repo = InMemoryNoteRepository()
    p_repo = InMemoryProfileRepository()
    d_repo = InMemoryDocumentRepository()
    c_repo = InMemoryConversationRepository()

    j_svc = JourneyService(j_repo, s_repo, t_repo, n_repo)
    s_svc = SectionService(s_repo, j_repo, t_repo, n_repo)
    t_svc = TopicService(t_repo, s_repo, n_repo, j_repo)
    n_svc = NoteService(n_repo, t_repo, s_repo, j_repo)
    prog_svc = ProgressService(j_repo, s_repo, t_repo, o_repo, r_repo)
    obj_svc = LearningObjectiveService(o_repo, t_repo, s_repo, j_repo)
    req_svc = ProjectRequirementService(r_repo, t_repo, s_repo, j_repo)

    provider = _RecordingMockProvider()
    ai_svc = AIService(provider=provider)
    doc_svc = DocumentService(document_repository=d_repo, ai_service=ai_svc)
    gen_svc = JourneyGenerationService(ai_service=ai_svc)
    struct_svc = JourneyStructureService(
        journey_service=j_svc,
        section_service=s_svc,
        topic_service=t_svc,
        objective_service=obj_svc,
        requirement_service=req_svc,
        note_service=n_svc,
        progress_service=prog_svc,
        document_service=doc_svc,
        journey_generation_service=gen_svc,
    )

    bundle = ServicesBundle(
        journey_service=j_svc,
        section_service=s_svc,
        topic_service=t_svc,
        note_service=n_svc,
        progress_service=prog_svc,
        learning_objective_service=obj_svc,
        project_requirement_service=req_svc,
        journey_structure_service=struct_svc,
    )
    action_svc = ActionService(
        proposal_repository=InMemoryActionProposalRepository(),
        tool_registry=ToolRegistry(),
        services_bundle=bundle,
    )
    conv_svc = ConversationService(
        conversation_repository=c_repo,
        ai_service=ai_svc,
        action_service=action_svc,
        services_bundle=bundle,
        document_repository=d_repo,
        profile_repository=p_repo,
    )
    return conv_svc, action_svc, d_repo, p_repo, bundle, provider


CLOUD_ROADMAP_MD = """# Cloud Platform Engineering Roadmap
Estimated Duration: 10 weeks
Weekly Study Schedule: 12 hours/week

## Goals
- Design resilient Kubernetes and Terraform infrastructure
- Automate CI/CD and observability pipelines

## Expected Outcomes
- Deploy a multi-service cluster with automated failover and Prometheus alerts

Technologies: Kubernetes, Terraform, Docker, GitHub Actions, Prometheus

## Phase 1: Containerization & Infrastructure as Code (Weeks 1-4)
Why It Matters: Reproducible infrastructure eliminates configuration drift.
Learning Objectives:
- Master multi-stage container builds and Terraform state management
Recommended Priorities:
- Prioritize remote state locking before production rollouts

### Module 1: Container Hardening & Multi-Stage Builds
Optimize image sizes and enforce non-root container execution.
- [ ] Build distroless application containers
- [ ] Scan container images for CVEs

### Project 1: Automated Infrastructure Provisioner
Project Description: Provision an application cluster using Terraform modules.
Objectives:
- Separate staging and production workspaces
Requirements:
- Store Terraform state securely with state locking
Deliverables:
- Reusable Terraform module repository and architecture diagram
Technologies: Terraform, Docker

## Phase 2: Kubernetes Operations & Observability (Weeks 5-10)
### Module 2: Workloads, Probes, and Autoscaling
Configure deployments, readiness probes, and HPAs.
- [ ] Configure liveness and readiness probes
- [ ] Define HorizontalPodAutoscaler thresholds

## Milestones
- Complete Terraform state milestone by Week 4
- Pass failover chaos drill by Week 10
"""


class TestDocumentFirstJourneyGeneration(unittest.TestCase):
    """Covers sufficient documents, missing info, ambiguous docs, and conversational fallback."""

    def test_system_prompt_places_document_first_rules_ahead_of_interview(self) -> None:
        lower_prompt = DEFAULT_SYSTEM_PROMPT.lower()
        doc_first_pos = lower_prompt.find("document-first analysis")
        interview_pos = lower_prompt.find("interactive planning interview")
        self.assertGreater(doc_first_pos, -1)
        self.assertGreater(interview_pos, doc_first_pos)
        self.assertIn("planning_questions", lower_prompt)
        self.assertIn("academic", lower_prompt)
        self.assertIn("hours per day", lower_prompt)

    def test_sufficient_general_document_analyzes_first_and_generates_immediately(self) -> None:
        conv_svc, action_svc, d_repo, _, bundle, provider = _build_full_conversation_stack()
        doc = d_repo.add(
            Document(
                user_id=1,
                filename="cloud_platform_roadmap.md",
                file_type="markdown",
                file_size_bytes=len(CLOUD_ROADMAP_MD.encode()),
                extracted_text=CLOUD_ROADMAP_MD,
            )
        )

        # Deterministic analysis must classify any rich non-AI roadmap domain as READY
        analysis = analyze_document_for_planning(doc)
        self.assertEqual(analysis.status, READINESS_READY)
        self.assertEqual(analysis.missing_or_ambiguous, ())
        covered_joined = "\n".join(analysis.already_covered)
        self.assertIn("10 weeks", covered_joined)
        self.assertIn("12 hours/week", covered_joined)
        self.assertIn("Phase 1", covered_joined)
        self.assertIn("Kubernetes", covered_joined)

        conv = conv_svc.create_conversation(user_id=1, title="Cloud Roadmap")
        proposal_payload = {
            "action_proposal": {
                "title": "Cloud Platform Engineering Roadmap",
                "actions": [
                    {
                        "tool": "create_journey",
                        "description": "Create Cloud Platform Engineering Roadmap preserving document structure",
                        "is_destructive": False,
                        "parameters": {
                            "title": "Cloud Platform Engineering Roadmap",
                            "description": "10-week infrastructure & Kubernetes roadmap.",
                            "goals": [
                                "Design resilient Kubernetes and Terraform infrastructure",
                                "Automate CI/CD and observability pipelines",
                            ],
                            "expected_outcomes": [
                                "Deploy a multi-service cluster with automated failover and Prometheus alerts"
                            ],
                            "estimated_duration": "10 weeks",
                            "weekly_study_schedule": "12 hours/week",
                            "target_skills": ["Kubernetes", "Terraform", "Docker"],
                            "sections": [
                                {
                                    "title": "Phase 1: Containerization & Infrastructure as Code",
                                    "duration": "Weeks 1-4",
                                    "why_it_matters": "Reproducible infrastructure eliminates configuration drift.",
                                    "learning_objectives": [
                                        "Master multi-stage container builds and Terraform state management"
                                    ],
                                    "recommended_priorities": [
                                        "Prioritize remote state locking before production rollouts"
                                    ],
                                    "topics": [
                                        {
                                            "title": "Container Hardening & Multi-Stage Builds",
                                            "item_type": "module",
                                            "description": "Optimize image sizes and enforce non-root execution.",
                                            "objectives": [
                                                "Build distroless application containers",
                                                "Scan container images for CVEs",
                                            ],
                                        },
                                        {
                                            "title": "Automated Infrastructure Provisioner",
                                            "item_type": "project",
                                            "description": "Provision an application cluster using Terraform modules.",
                                            "project_details": {
                                                "description": "Provision cluster with Terraform modules.",
                                                "objectives": ["Separate staging and production workspaces"],
                                                "deliverables": ["Reusable Terraform module repository"],
                                                "technologies": ["Terraform", "Docker"],
                                            },
                                            "requirements": [
                                                {
                                                    "description": "Store Terraform state securely with state locking",
                                                    "requirement_type": "requirement",
                                                },
                                                {
                                                    "description": "Reusable Terraform module repository",
                                                    "requirement_type": "deliverable",
                                                },
                                            ],
                                        },
                                    ],
                                },
                                {
                                    "title": "Phase 2: Kubernetes Operations & Observability",
                                    "duration": "Weeks 5-10",
                                    "topics": [
                                        {
                                            "title": "Workloads, Probes, and Autoscaling",
                                            "item_type": "module",
                                            "objectives": [
                                                "Configure liveness and readiness probes",
                                                "Define HorizontalPodAutoscaler thresholds",
                                            ],
                                        }
                                    ],
                                },
                            ],
                        },
                    }
                ],
            }
        }
        provider.enqueue_response(
            "I analyzed your Cloud Platform Engineering Roadmap document and built the complete plan.\n\n"
            f"```proposal\n{json.dumps(proposal_payload)}\n```"
        )

        _, assistant_msg, proposal, planning_quiz = conv_svc.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=1,
            content="Generate a learning journey from my uploaded document.",
            document_id=doc.id,
        )

        # Prompt passed to AI must include structured extraction & READY verdict forbidding questions
        system_sent = provider.recorded_messages[-1][0][1]
        self.assertIn("READY TO GENERATE IMMEDIATELY", system_sent)
        self.assertIn("Do NOT ask clarification questions", system_sent)
        self.assertIn("STRUCTURED DOCUMENT EXTRACTION", system_sent)
        self.assertIn("Container Hardening & Multi-Stage Builds", system_sent)

        # Response immediately produces proposal with zero redundant planning_questions
        self.assertIsNone(planning_quiz)
        self.assertIsNotNone(proposal)
        assert proposal is not None

        # Approving proposal persists enriched journey, phases, modules, objectives & project requirements
        exec_proposal, _ = action_svc.approve_and_execute_proposal(proposal.id or 1, user_id=1)
        self.assertEqual(exec_proposal.status, "executed")
        journeys = bundle.journey_service.list_journeys(user_id=1)
        self.assertEqual(len(journeys), 1)
        self.assertEqual(journeys[0].estimated_duration, "10 weeks")
        self.assertEqual(journeys[0].weekly_study_schedule, "12 hours/week")
        sections = bundle.section_service.list_sections(journeys[0].id or 1, user_id=1)
        self.assertEqual(len(sections), 2)
        self.assertEqual(sections[0].duration, "Weeks 1-4")
        topics_s1 = bundle.topic_service.list_topics(sections[0].id or 1, user_id=1)
        self.assertEqual(topics_s1[1].item_type, "project")
        assert bundle.learning_objective_service is not None
        self.assertEqual(
            len(bundle.learning_objective_service.list_objectives(topics_s1[0].id or 1, user_id=1)),
            2,
        )

    def test_missing_info_document_detects_gaps_without_repeating_profile_or_doc_facts(self) -> None:
        conv_svc, _, d_repo, p_repo, _, provider = _build_full_conversation_stack()

        # Populate user's Knowledge Profile with a stated goal and skills
        p_repo.add_item(
            ProfileItem(
                user_id=2,
                name="FastAPI",
                category="technology",
                level="intermediate",
                is_confirmed=True,
            )
        )
        p_repo.add_item(
            ProfileItem(
                user_id=2,
                name="Become a Senior Distributed Systems Engineer",
                category="goal",
                is_confirmed=True,
            )
        )
        profile: LearningProfile = p_repo.get_profile(2)

        cv_text = (
            "Curriculum Vitae - Sara Ali\n"
            "Work Experience: Backend Engineer (Python, PostgreSQL, Redis)\n"
            "Education: B.Sc. Computer Science\n"
        )
        cv_doc = d_repo.add(
            Document(
                user_id=2,
                filename="sara_cv.txt",
                file_type="text",
                file_size_bytes=len(cv_text.encode()),
                extracted_text=cv_text,
            )
        )

        # Without timeline/hours -> detects MISSING_ESSENTIAL_INFO cleanly while honoring profile goal
        analysis = analyze_document_for_planning(cv_doc, profile=profile)
        self.assertEqual(analysis.status, READINESS_MISSING)
        covered_str = "\n".join(analysis.already_covered)
        missing_str = "\n".join(analysis.missing_or_ambiguous)
        self.assertIn("Senior Distributed Systems Engineer", covered_str)
        self.assertIn("FastAPI", covered_str)
        self.assertNotIn("Target learning goal", missing_str)
        self.assertIn("Target timeline", missing_str)
        self.assertIn("study hours", missing_str.lower())

        # Trigger conversation message and verify prompt warns AI to ask ONLY missing details
        conv = conv_svc.create_conversation(user_id=2, title="CV Plan")
        provider.enqueue_response(
            "I reviewed your CV and profile goal. Let me ask just your schedule constraints.\n\n"
            "```planning_questions\n"
            '{"planning_questions": {"title": "Study Constraints", "questions": [{"id": "timeline", "question": "What target timeline works best?", "options": ["4 weeks", "8 weeks", "12 weeks", "6 months", "Other"]}, {"id": "hours", "question": "How many hours per week can you study?", "options": ["5 hours", "10 hours", "15 hours", "20+ hours", "Other"]}]}}\n'
            "```"
        )
        _, _, _, pq = conv_svc.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=2,
            content="Create a roadmap based on my attached CV.",
            document_id=cv_doc.id,
        )
        self.assertIsNotNone(pq)
        assert pq is not None
        self.assertEqual(len(pq["questions"]), 2)
        system_sent = provider.recorded_messages[-1][0][1]
        self.assertIn("MISSING ESSENTIAL INFORMATION", system_sent)
        self.assertIn("ALREADY COVERED IN DOCUMENT / USER CONTEXT", system_sent)

    def test_ambiguous_document_detects_competing_tracks_for_targeted_clarification(self) -> None:
        conv_svc, _, d_repo, _, _, provider = _build_full_conversation_stack()
        ambiguous_md = """# Fullstack Bootcamp Options
Choose between two distinct tracks depending on your background (Beginner or Advanced):

## Option A: Frontend React Track
Duration: 6 weeks
- [ ] Master React Server Components
- [ ] Build Design Systems with Tailwind

## Option B: Backend Distributed APIs Track
Duration: 12 weeks
- [ ] Master Event-Driven Microservices
- [ ] Build Kafka & PostgreSQL Outbox Service
"""
        doc = d_repo.add(
            Document(
                user_id=3,
                filename="bootcamp_tracks.md",
                file_type="markdown",
                file_size_bytes=len(ambiguous_md.encode()),
                extracted_text=ambiguous_md,
            )
        )

        analysis = analyze_document_for_planning(doc)
        self.assertEqual(analysis.status, READINESS_AMBIGUOUS)
        self.assertTrue(len(analysis.ambiguities) >= 1)

        conv = conv_svc.create_conversation(user_id=3, title="Bootcamp Selection")
        provider.enqueue_response(
            "Your document includes both a 6-week Frontend React track and a 12-week Backend APIs track. Which track and level do you want me to generate?"
        )
        _, assistant_msg, proposal, _ = conv_svc.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=3,
            content="Build a journey from bootcamp_tracks.md",
            document_id=None,  # Also verifies filename-based resolution without explicit document_id!
        )
        self.assertIsNone(proposal)
        self.assertIn("Option A", assistant_msg.content + provider.recorded_messages[-1][0][1])
        system_sent = provider.recorded_messages[-1][0][1]
        self.assertIn("AMBIGUOUS — CLARIFY ONLY THE AMBIGUITIES", system_sent)

    def test_unrelated_uploaded_document_does_not_hijack_standard_chat_planning(self) -> None:
        conv_svc, _, d_repo, _, _, provider = _build_full_conversation_stack()
        d_repo.add(
            Document(
                user_id=4,
                filename="old_notes.txt",
                file_type="text",
                file_size_bytes=120,
                extracted_text="Random archived reading notes on Linux sockets.",
            )
        )
        conv = conv_svc.create_conversation(user_id=4, title="General Planning")
        provider.enqueue_response(
            "Let's tailor your plan.\n\n"
            "```planning_questions\n"
            '{"planning_questions": {"title": "Customize Plan", "questions": [{"id": "track", "question": "What kind of learning track?", "options": ["Career", "Academic", "Deep Technical Mastery", "Startup", "Other"]}]}}\n'
            "```"
        )
        _, _, proposal, pq = conv_svc.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=4,
            content="Help me plan a brand-new Rust systems learning roadmap.",
            document_id=None,
        )
        self.assertIsNone(proposal)
        self.assertIsNotNone(pq)
        system_sent = provider.recorded_messages[-1][0][1]
        self.assertNotIn("Attached Document Analysis", system_sent)

    def test_detailed_roadmap_chat_uses_generate_journey_from_document_and_preserves_all_items(self) -> None:
        conv_svc, action_svc, d_repo, _, bundle, provider = _build_full_conversation_stack()
        large_roadmap = """# Distributed Systems Track
Estimated Duration: 8 weeks
Weekly Study Schedule: 10 hours/week
Technologies: Go, gRPC, PostgreSQL, Docker

## Phase 1: Core Foundations (Weeks 1-4)
### Module 1: Concurrency Patterns
- [ ] Goroutines and channels
### Module 2: Context Cancellation
- [ ] Timeouts and deadlines
### Module 3: Structured Logging
- [ ] Context-aware trace fields
### Module 4: Graceful Shutdown
- [ ] OS signal handling
### Project 1: Worker Pool Service
Requirements:
- Bounded worker queue
Deliverables:
- Benchmark suite

## Phase 2: Data & Consensus (Weeks 5-8)
### Module 5: Storage Indexes
- [ ] B-Tree vs LSM tradeoffs
### Module 6: Connection Pooling
- [ ] Backpressure handling
### Module 7: gRPC Contracts
- [ ] Schema evolution rules
### Module 8: Idempotency Keys
- [ ] Retry-safe handlers
"""
        doc = d_repo.add(
            Document(
                user_id=5,
                filename="distributed_track.md",
                file_type="markdown",
                file_size_bytes=len(large_roadmap.encode()),
                extracted_text=large_roadmap,
            )
        )
        conv = conv_svc.create_conversation(user_id=5, title="New Chat")

        # 1. Chat AI sees compact prompt and emits generate_journey_from_document proposal
        provider.enqueue_response(
            "I reviewed your 8-week Distributed Systems Track.\n\n"
            "```proposal\n"
            f'{{"action_proposal": {{"title": "Distributed Systems Track", "actions": [{{"tool": "generate_journey_from_document", "description": "Generate full structured roadmap", "parameters": {{"document_id": {doc.id}, "title": "Distributed Systems Track"}}, "is_destructive": false}}]}}}}\n'
            "```"
        )
        _, _, proposal, pq = conv_svc.send_message_detailed(
            conversation_id=conv.id or 1,
            user_id=5,
            content="Generate the complete learning journey from my document.",
            document_id=doc.id,
        )
        self.assertIsNone(pq)
        self.assertIsNotNone(proposal)
        assert proposal is not None
        chat_system_prompt = provider.recorded_messages[-1][0][1]
        self.assertIn("generate_journey_from_document", chat_system_prompt)
        self.assertLess(len(chat_system_prompt), 16000)
        preview_secs = proposal.actions[0].parameters.get("preview_sections")
        self.assertIsInstance(preview_secs, list)
        assert isinstance(preview_secs, list)
        self.assertEqual(len(preview_secs), 2)
        self.assertEqual(len(preview_secs[0]["topics"]) + len(preview_secs[1]["topics"]), 9)

        # 2. Executing proposal uses compact enrichment mode and merges ALL 9 extracted items intact
        enrichment_json = {
            "title": "Distributed Systems Track",
            "description": "8-week Go and PostgreSQL distributed systems path.",
            "goals": ["Master Go concurrency and resilient APIs"],
            "expected_outcomes": ["Ship a benchmarked worker pool service"],
            "estimated_duration": "8 weeks",
            "weekly_study_schedule": "10 hours/week",
            "target_skills": ["Go", "gRPC", "PostgreSQL", "Docker"],
            "phases": [
                {
                    "order": 1,
                    "title": "Phase 1: Core Foundations",
                    "duration": "Weeks 1-4",
                    "why_it_matters": "Concurrency foundations prevent leaks under load.",
                    "learning_objectives": ["Handle cancellation and timeouts safely"],
                    "recommended_priorities": ["Prioritize graceful shutdown"],
                },
                {
                    "order": 2,
                    "title": "Phase 2: Data & Consensus",
                    "duration": "Weeks 5-8",
                    "why_it_matters": "Storage and protocol guarantees ensure reliability.",
                    "learning_objectives": ["Design idempotent write paths"],
                    "recommended_priorities": ["Validate index behavior under load"],
                },
            ],
        }
        provider.enqueue_response(json.dumps(enrichment_json))
        exec_prop, results = action_svc.approve_and_execute_proposal(proposal.id or 1, user_id=5)
        self.assertEqual(exec_prop.status, "executed")
        self.assertEqual(len(results), 1)
        assert results[0].data is not None
        sections = bundle.section_service.list_sections(results[0].data["id"], user_id=5)
        self.assertEqual(len(sections), 2)
        p1_topics = bundle.topic_service.list_topics(sections[0].id or 1, user_id=5)
        p2_topics = bundle.topic_service.list_topics(sections[1].id or 1, user_id=5)
        self.assertEqual(len(p1_topics) + len(p2_topics), 9)
        self.assertTrue(any(t.item_type == "project" for t in p1_topics))


if __name__ == "__main__":
    unittest.main()
