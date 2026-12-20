"""Conversation service orchestrating multi-turn dialogues with Masar AI."""

import json
import re
from datetime import datetime, timezone
from typing import Any, Optional

from masar.application.interfaces.repositories.conversation_repository import (
    ConversationRepository,
)
from masar.application.interfaces.repositories.document_repository import (
    DocumentRepository,
)
from masar.application.interfaces.repositories.profile_repository import (
    ProfileRepository,
)
from masar.application.services._document_planning import (
    analyze_document_for_planning,
    format_document_analysis_for_prompt,
)
from masar.application.services.action_service import ActionService
from masar.application.services.ai_service import AIService
from masar.application.services.tool_registry import ServicesBundle
from masar.domain.exceptions.ai import AIProviderError
from masar.domain.exceptions.base import EmptyFieldError, InvalidIdError
from masar.domain.exceptions.conversation import (
    ConversationAccessDeniedError,
    ConversationNotFoundError,
)
from masar.domain.models.action import ActionProposal, ProposedAction
from masar.domain.models.ai import ChatMessage
from masar.domain.models.conversation import Conversation, ConversationMessage
from masar.domain.models.document import Document
from masar.domain.models.profile import LearningProfile

DEFAULT_SYSTEM_PROMPT = (
    "You are Masar AI, an intelligent personal technical learning mentor and engineering advisor.\n"
    "Guide developers with clarity, depth, honesty, and practical realism.\n\n"
    "### Verified Profile Grounding & Anti-Fabrication:\n"
    "1. Verified Profile Access: Reference ONLY confirmed profile facts (bio, confirmed skills, technologies, "
    "languages, confirmed projects, experience, education) and documents belonging to the current user.\n"
    "   - NEVER invent, guess, or imply certificates, degrees, experience, projects, skills, or goals that are missing or unconfirmed.\n"
    "   - If background or goals are missing or unconfirmed, omit them or ask the user—never treat gaps as facts.\n"
    "2. Document-First Analysis Before Asking Questions (HIGHEST PRIORITY when a document is attached/referenced):\n"
    "   - Inspect extracted roadmap structure (goals, outcomes, phases, durations, topics, objectives, projects, "
    "deliverables, skills, schedules) alongside confirmed profile facts first.\n"
    "   - NEVER ask questions for details already provided in a structured roadmap document or verified profile.\n"
    "   - If marked READY TO GENERATE IMMEDIATELY below, emit the COMPLETE `create_journey` inside ```proposal "
    "preserving all extracted structure, phases, durations, modules, projects, requirements, deliverables, and notes. Do NOT emit ```planning_questions.\n"
    "   - Only if details are missing or ambiguous (e.g. an unstructured CV or competing tracks), ask 1-3 targeted clarifying questions.\n"
    "3. Interactive Planning Interview & Target Goal Rules (when NO sufficient roadmap document exists):\n"
    "   Collect missing essentials FIRST instead of guessing:\n"
    "   (a) Career goal / target role — NEVER assume target role from saved profile goals, resume, or prior Masar journeys "
    "unless explicitly stated/confirmed in THIS conversation. When asked generally to plan a roadmap, ALWAYS ask career goal.\n"
    "   (b) Current experience — Reuse confirmed profile experience/skills automatically; ask ONLY if missing.\n"
    "   (c) Weekly study availability & timeline — Ask weekly hours (hours per day / week) and timeline unless stated.\n"
    "   CONFLICTING GOALS RULE: Explicit career goals stated in conversation STRICTLY OVERRIDE saved profile goals "
    "and prior journeys. Match title, description, goals, expected_outcomes, target_skills, phases, topics, and projects 100% "
    "to the explicit goal, carrying over only transferable verified skills.\n"
    "   FORMAT RULE: Never write questions as plain bullets; output a 1-2 sentence greeting plus ```planning_questions "
    'JSON where every question has 5 options with `"Other"` 5th:\n'
    "```planning_questions\n"
    "{\n"
    '  "planning_questions": {\n'
    '    "title": "Customize Your Learning Plan",\n'
    '    "questions": [\n'
    "      {\n"
    '        "id": "career_goal",\n'
    '        "question": "What target career role or goal is this roadmap for?",\n'
    '        "options": ["Backend Engineering", "Data Analysis & BI", "AI / ML Engineering", "Academic Mastery", "Other"]\n'
    "      },\n"
    "      {\n"
    '        "id": "current_experience",\n'
    '        "question": "What is your current experience level here?",\n'
    '        "options": ["Complete beginner", "Foundations / coursework", "Small personal projects", "Professional transitioning", "Other"]\n'
    "      },\n"
    "      {\n"
    '        "id": "weekly_hours",\n'
    '        "question": "How many hours per week (or hours per day) can you study?",\n'
    '        "options": ["3-5 hrs/week (~1 hour per day)", "6-10 hrs/week", "11-15 hrs/week", "16+ hrs/week", "Other"]\n'
    "      },\n"
    "      {\n"
    '        "id": "timeline",\n'
    '        "question": "What target timeline works best?",\n'
    '        "options": ["4-6 weeks (Sprint)", "2-3 months (Balanced)", "6 months (Comprehensive)", "Flexible", "Other"]\n'
    "      }\n"
    "    ]\n"
    "  }\n"
    "}\n"
    "```\n"
    "   Skip ```planning_questions once essentials are known. Upon user answers or confirmation ('yes', 'proceed', 'generate'), "
    "IMMEDIATELY emit the COMPLETE `create_journey` inside ```proposal (never ask 'Shall I proceed?'). "
    "For profile edits, bio updates, document extraction, or journey modifications, propose actions directly in ```proposal.\n"
    "4. Realistic Workload Calibration: Scope phases, project count, and deliverables to fit stated hours/week and duration "
    "(e.g. 4 hrs/week over 3 months (~50h total) -> 3-4 phases with 1-2 focused mini-projects, not 4 heavy capstones).\n\n"
    "### Proposing Learning Plans & Application Actions:\n"
    "CRITICAL RULES FOR JOURNEY PROPOSALS:\n"
    "- NEVER propose an empty `create_journey`; include structured sections and granular topics.\n"
    "- Align title, description, goals, expected_outcomes, estimated_duration, weekly_study_schedule, target_skills, "
    "phases, and projects strictly with the requested career goal and verified profile.\n"
    "- Keep conversational prose brief (2-4 sentences); never duplicate tables above ```proposal or expose tool internals.\n"
    "- Keep generated journeys compact (3-5 phases, 3-4 items per phase, titles < 90 chars, concise `note` < 220 chars).\n"
    "- Append one ```proposal block at the end:\n"
    '- Preferred structure for creating a complete learning journey atomically with rich metadata, phases, modules, objectives, projects, and notes:\n'
    "```proposal\n"
    "{\n"
    '  "action_proposal": {\n'
    '    "title": "<Human-readable title for the plan>",\n'
    '    "actions": [\n'
    "      {\n"
    '        "tool": "create_journey",\n'
    '        "description": "Create structured learning roadmap with phases, modules, projects, and objectives",\n'
    '        "parameters": {\n'
    '          "title": "<Journey Title>",\n'
    '          "description": "<Clear roadmap goal and overview>",\n'
    '          "goals": ["<Goal 1>"],\n'
    '          "expected_outcomes": ["<Outcome 1>"],\n'
    '          "estimated_duration": "<Duration if specified, e.g. 8 weeks>",\n'
    '          "weekly_study_schedule": "<Schedule if specified, e.g. 10 hrs/week>",\n'
    '          "target_skills": ["<Skill 1>"],\n'
    '          "sections": [\n'
    "            {\n"
    '              "title": "Phase 1: Foundations",\n'
    '              "duration": "Weeks 1-2",\n'
    '              "why_it_matters": "<Phase explanation>",\n'
    '              "learning_objectives": ["<Phase objective>"],\n'
    '              "recommended_priorities": ["<Priority>"],\n'
    '              "topics": [\n'
    '                {"title": "Module 1.1", "item_type": "module", "description": "<Details>", "objectives": ["<Objective 1>"], "note": "<Practice task or milestone>"},\n'
    '                {"title": "Capstone Project", "item_type": "project", "description": "<Project scope>", "project_details": {"description": "<Scope>", "objectives": ["<Obj>"], "deliverables": ["<Deliv>"], "technologies": ["<Tech>"]}, "requirements": [{"description": "<Requirement>", "requirement_type": "requirement"}]}\n'
    "              ]\n"
    "            }\n"
    "          ]\n"
    "        },\n"
    '        "is_destructive": false\n'
    "      }\n"
    "    ]\n"
    "  }\n"
    "}\n"
    "```\n"
    "Available tools:\n"
    "- Journeys & Roadmaps:\n"
    "  * generate_journey_from_document(document_id, title?, extra_instructions?) — BEST for detailed uploaded roadmap documents (preserves all extracted phases, modules, objectives, projects, deliverables, and schedules fast & completely)\n"
    "  * create_journey(title, description, goals?, expected_outcomes?, estimated_duration?, weekly_study_schedule?, target_skills?, sections?)\n"
    "  * update_journey(journey_id, title, description)\n"
    "  * delete_journey(journey_id) [destructive]\n"
    "  * create_section(journey_id, title)\n"
    "  * update_section(section_id, title)\n"
    "  * delete_section(section_id) [destructive]\n"
    "  * create_topic(section_id, title)\n"
    "  * update_topic(topic_id, title)\n"
    "  * complete_topic(topic_id)\n"
    "  * pending_topic(topic_id)\n"
    "  * delete_topic(topic_id) [destructive]\n"
    "  * create_note(topic_id, content)\n"
    "  * update_note(note_id, content)\n"
    "  * delete_note(note_id) [destructive]\n"
    "  * get_journey_progress(journey_id)\n"
    "  * get_section_progress(section_id)\n"
    "- Personal Knowledge Profile & Attached Documents:\n"
    "  * get_profile()\n"
    "  * add_profile_item(name, category, level?, description?, duration?, tools_used?, is_confirmed?, source_type?, source_id?)\n"
    "    (categories: skill, technology, language, experience, project, knowledge, goal; levels: beginner, intermediate, advanced, expert)\n"
    "  * update_profile_item(item_id, name?, category?, level?, description?, duration?, tools_used?, is_confirmed?)\n"
    "  * confirm_profile_item(item_id)\n"
    "  * delete_profile_item(item_id) [destructive]\n"
    "  * update_profile_bio(bio)\n"
    "  * extract_profile_from_document(document_id)\n\n"
    "When updating or deleting existing items, always use the exact numeric IDs shown in the user's context as integers (for example: 65, NEVER '#65').\n"
    "When the user attaches a document or asks to extract/add/update/delete profile or journey items, combine all requested actions into ONE ```proposal block so the user can review and apply them in a single click.\n"
    "When updating an existing journey with multiple steps, chain actions using '$<index>.id' (e.g. '$0.id', '$1.id').\n\n"
    "### Adaptive Learning Tracking & Strict Human-in-the-Loop Integrity:\n"
    "1. Actual Progress Visibility: You have real-time visibility into the user's active journeys, completion percentages, topics, notes, and personal knowledge profile.\n"
    "2. Discussing Topics & Difficulties: Identify knowledge gaps, prerequisite deficiencies, or unnecessary repetition and explain the pedagogical reasoning behind your recommendations.\n"
    "3. Strict Human-in-the-Loop Integrity: NEVER mark a topic as completed autonomously merely because the user asked a question or discussed it. All progress updates and journey modifications must be proposed for user approval."
)


class ConversationService:
    """Coordinates conversational workflows, message persistence, and AI responses."""

    def __init__(
        self,
        conversation_repository: ConversationRepository,
        ai_service: AIService,
        system_prompt: str = DEFAULT_SYSTEM_PROMPT,
        action_service: Optional[ActionService] = None,
        services_bundle: Optional[ServicesBundle] = None,
        document_repository: Optional[DocumentRepository] = None,
        profile_repository: Optional[ProfileRepository] = None,
    ) -> None:
        self._repo = conversation_repository
        self._ai = ai_service
        self._system_prompt = system_prompt
        self._action_service = action_service
        self._services_bundle = services_bundle
        self._document_repo = document_repository
        self._profile_repo = profile_repository

    @staticmethod
    def _trim_context_text(raw: Optional[str], max_len: int) -> str:
        """Trim descriptive profile/journey text cleanly at word boundaries."""
        if not raw:
            return ""
        compact = " ".join(raw.split())
        if len(compact) <= max_len:
            return compact
        clipped = compact[: max(1, max_len - 1)].rstrip()
        if " " in clipped and len(clipped) > max_len // 2:
            clipped = clipped.rsplit(" ", 1)[0].rstrip()
        return f"{clipped}…"

    @staticmethod
    def _dedupe_profile_items(items: list[Any]) -> list[Any]:
        """Deduplicate profile entries by (category, normalized name), keeping the richest detail."""
        by_key: dict[tuple[str, str], Any] = {}
        order: list[tuple[str, str]] = []

        def richness_score(item: Any) -> tuple[int, int]:
            return (
                1 if getattr(item, "is_confirmed", False) else 0,
                len(getattr(item, "description", "") or "")
                + len(getattr(item, "tools_used", ()) or ()) * 15
                + len(getattr(item, "highlights", ()) or ()) * 15,
            )

        for item in items:
            norm_name = " ".join(str(getattr(item, "name", "") or "").split()).lower()
            norm_cat = str(getattr(item, "category", "") or "").strip().lower()
            key = (norm_cat, norm_name)
            if key not in by_key:
                by_key[key] = item
                order.append(key)
            elif richness_score(item) > richness_score(by_key[key]):
                by_key[key] = item

        return [by_key[k] for k in order]

    def _build_user_context(self, user_id: int) -> str:
        """Construct a verified, user-isolated snapshot of roadmaps, Knowledge Profile, and documents."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")

        lines: list[str] = []

        if self._services_bundle:
            journeys = [
                j
                for j in self._services_bundle.journey_service.list_journeys(user_id=user_id)
                if j.user_id == user_id
            ]
            if not journeys:
                lines.append("### User's Current Learning Roadmaps in Masar:")
                lines.append("User currently has no existing learning journeys in Masar.")
            else:
                lines.append(
                    "### User's Current Learning Roadmaps in Masar "
                    "(Existing tracks ONLY — do NOT assume the user wants a new roadmap for the same role unless requested):"
                )
                journey_entries = self._services_bundle.progress_service.calculate_all_journeys_progress(
                    user_id
                )
                all_section_ids = [
                    s.id
                    for _, _, sec_entries in journey_entries
                    for s, _, _ in sec_entries
                    if s.id is not None
                ]
                topics_by_sec: dict[int, list[Any]] = {}
                if all_section_ids:
                    for t in self._services_bundle.topic_service._topic_repository.get_by_section_ids(
                        all_section_ids
                    ):
                        topics_by_sec.setdefault(t.section_id, []).append(t)

                for j, prog, sec_entries in journey_entries:
                    trimmed_desc = self._trim_context_text(j.description, 120)
                    desc = f" ({trimmed_desc})" if trimmed_desc else ""
                    lines.append(
                        f"- Journey #{j.id}: '{j.title}'{desc} "
                        f"[{prog.percentage:.0f}% completed ({prog.completed_topics}/{prog.total_topics} topics)]"
                    )
                    for s, _, _ in sec_entries:
                        topics = topics_by_sec.get(s.id, []) if s.id is not None else []
                        visible_topics = topics[:12]
                        topic_summaries = [
                            f"Topic #{t.id}: '{t.title}'" + (" [completed]" if t.is_completed else "")
                            for t in visible_topics
                        ]
                        if len(topics) > 12:
                            topic_summaries.append(f"+{len(topics) - 12} more")
                        topic_str = (
                            f" (Topics: {', '.join(topic_summaries)})"
                            if topic_summaries
                            else " (No topics yet)"
                        )
                        lines.append(f"  * Section #{s.id}: '{s.title}'{topic_str}")

        if self._profile_repo:
            profile = self._profile_repo.get_profile(user_id)
            if profile.items or profile.bio:
                lines.append(
                    "\n### Verified Personal Knowledge Profile "
                    "(Confirmed Facts Only — NEVER invent missing certificates, degrees, projects, or experience):"
                )
                if profile.bio:
                    lines.append(f"Background Bio: {self._trim_context_text(profile.bio, 400)}")

                def format_item(item: Any) -> str:
                    parts = [f"[ID: #{item.id}] {item.name} ({item.category})"]
                    meta: list[str] = []
                    if getattr(item, "role", None):
                        meta.append(f"role: {item.role}")
                    if getattr(item, "organization", None):
                        meta.append(f"org: {item.organization}")
                    if item.level:
                        meta.append(item.level)
                    if getattr(item, "status", None):
                        meta.append(f"status: {item.status}")
                    if getattr(item, "is_current", False):
                        meta.append("current")
                    if getattr(item, "start_date", None) or getattr(item, "end_date", None):
                        s_d = item.start_date or ""
                        e_d = "Present" if item.is_current else (item.end_date or "")
                        date_str = f"{s_d} - {e_d}".strip(" -")
                        if date_str:
                            meta.append(date_str)
                    if item.duration:
                        meta.append(f"duration: {item.duration}")
                    if item.tools_used:
                        meta.append(f"tools: {', '.join(item.tools_used[:6])}")
                    if getattr(item, "highlights", None):
                        clipped_hl = [self._trim_context_text(h, 80) for h in item.highlights[:2]]
                        meta.append(f"highlights: {'; '.join(clipped_hl)}")
                    detail = f" ({'; '.join(meta)})" if meta else ""
                    trimmed_desc = self._trim_context_text(item.description, 140)
                    desc = f" — {trimmed_desc}" if trimmed_desc else ""
                    return f"{parts[0]}{detail}{desc}"

                confirmed = self._dedupe_profile_items(
                    [i for i in profile.confirmed_items if i.user_id == user_id]
                )
                if confirmed:
                    current_exp = [
                        format_item(i)
                        for i in confirmed
                        if i.category in {"project", "experience", "education"}
                        and (i.is_current or i.status in {"active", "in_progress"})
                    ]
                    if current_exp:
                        lines.append("- Current Roles, Active Projects & Ongoing Education (Confirmed):")
                        for p_str in current_exp:
                            lines.append(f"  * {p_str}")

                    past_exp = [
                        format_item(i)
                        for i in confirmed
                        if i.category in {"project", "experience", "education"}
                        and not (i.is_current or i.status in {"active", "in_progress"})
                    ]
                    if past_exp:
                        lines.append("- Previous Experience & Completed Projects / Education (Confirmed Historical Background):")
                        for p_str in past_exp:
                            lines.append(f"  * {p_str}")

                    if not current_exp and not past_exp:
                        lines.append("- Verified Experience, Projects & Education: None confirmed yet.")

                    skills_and_tech = [
                        format_item(i)
                        for i in confirmed
                        if i.category in {"skill", "technology", "language", "knowledge"}
                    ]
                    if skills_and_tech:
                        lines.append(
                            f"- Proven Confirmed Skills, Technologies & Languages: {', '.join(skills_and_tech)}"
                        )
                    else:
                        lines.append("- Verified Skills & Technologies: None confirmed yet.")

                    active_goals = [
                        format_item(i)
                        for i in confirmed
                        if i.category == "goal" and i.status not in {"completed", "paused"}
                    ]
                    if active_goals:
                        lines.append(
                            "- Saved Profile Career Goals (Historical preference ONLY — NEVER auto-assume as "
                            "current roadmap target unless explicitly confirmed in this conversation; explicit chat "
                            f"goals ALWAYS override this): {', '.join(active_goals)}"
                        )

                    past_goals = [
                        format_item(i)
                        for i in confirmed
                        if i.category == "goal" and i.status in {"completed", "paused"}
                    ]
                    if past_goals:
                        lines.append(f"- Past / Paused Goals: {', '.join(past_goals)}")
                else:
                    lines.append("- Verified Experience, Projects, Education & Skills: None confirmed yet.")

                # Never leak unconfirmed/inferred item names into mentor facts; record pending count only.
                inferred_count = sum(1 for i in profile.inferred_items if i.user_id == user_id)
                if inferred_count > 0:
                    lines.append(
                        f"- Unconfirmed Profile Suggestions: {inferred_count} pending item(s) awaiting user confirmation "
                        "(excluded from verified background — do NOT cite, infer, or treat as confirmed facts)."
                    )

        if self._document_repo:
            docs = [
                doc
                for doc in self._document_repo.list_by_user_id(user_id)
                if doc.user_id == user_id
            ]
            if docs:
                lines.append(
                    "\n### User's Uploaded Documents "
                    "(Exclusive to this user — unconfirmed details inside files are NOT verified profile facts unless confirmed):"
                )
                for doc in docs:
                    summary_text = f" — Summary: {doc.summary[:300]}" if doc.summary else ""
                    lines.append(
                        f"- Document #{doc.id}: '{doc.filename}' ({doc.file_type}){summary_text}"
                    )

        return "\n".join(lines)

    def create_conversation(
        self, user_id: int, title: Optional[str] = None
    ) -> Conversation:
        """Create and persist a new conversation for an authenticated user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")

        resolved_title = title.strip() if title and title.strip() else "New Conversation"
        conv = Conversation(user_id=user_id, title=resolved_title)
        return self._repo.add_conversation(conv)

    def list_conversations(self, user_id: int) -> list[Conversation]:
        """List all conversations for a specific user ordered by latest activity."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        return self._repo.get_conversations_by_user_id(user_id)

    def get_conversation(
        self, conversation_id: int, user_id: int
    ) -> tuple[Conversation, list[ConversationMessage]]:
        """Retrieve a conversation and its messages, enforcing user ownership."""
        conv = self._verify_ownership(conversation_id, user_id)
        messages = self._repo.get_messages_by_conversation_id(conversation_id)
        return conv, messages

    def update_title(
        self, conversation_id: int, user_id: int, title: str
    ) -> Conversation:
        """Update a conversation's title."""
        conv = self._verify_ownership(conversation_id, user_id)
        conv.update_title(title)
        return self._repo.update_conversation(conv)

    def delete_conversation(self, conversation_id: int, user_id: int) -> bool:
        """Delete a conversation and its associated messages."""
        self._verify_ownership(conversation_id, user_id)
        return self._repo.delete_conversation(conversation_id)

    def send_message(
        self,
        conversation_id: int,
        user_id: int,
        content: str,
        document_id: Optional[int] = None,
    ) -> tuple[ConversationMessage, ConversationMessage, Optional[ActionProposal]]:
        """Record user message, dispatch multi-turn dialogue to AI, and persist response."""
        saved_user_msg, saved_assistant_msg, proposal, _ = self.send_message_detailed(
            conversation_id=conversation_id,
            user_id=user_id,
            content=content,
            document_id=document_id,
        )
        return saved_user_msg, saved_assistant_msg, proposal

    _DEFAULT_TITLES: tuple[str, ...] = ("new conversation", "new chat")
    _MAX_CONTEXT_MESSAGES: int = 24
    _MAX_DOCUMENT_EXCERPT_CHARS: int = 14000

    def _resolve_target_document(
        self,
        user_id: int,
        clean_content: str,
        document_id: Optional[int],
    ) -> Optional[Document]:
        """Resolve an attached document explicitly or by clear reference in the user's message."""
        if self._document_repo is None:
            return None

        if document_id is not None:
            doc = self._document_repo.get_by_id(document_id)
            if doc is not None and doc.user_id == user_id:
                return doc
            return None

        docs = self._document_repo.list_by_user_id(user_id)
        if not docs:
            return None

        id_match = re.search(r"\b(?:document|doc)\s*#?(\d+)\b", clean_content, re.IGNORECASE)
        if id_match:
            ref_id = int(id_match.group(1))
            for doc in docs:
                if doc.id == ref_id:
                    return doc

        lower_msg = clean_content.lower()
        filename_matches = [doc for doc in docs if doc.filename and doc.filename.lower() in lower_msg]
        if filename_matches:
            filename_matches.sort(key=lambda d: len(d.filename), reverse=True)
            return filename_matches[0]

        if len(docs) == 1 and re.search(
            r"\b(?:attached|uploaded|this|the|my)\s+(?:document|pdf|file|syllabus|roadmap)\b",
            lower_msg,
        ):
            return docs[0]

        return None

    @staticmethod
    def _build_auto_title(content: str) -> str:
        """Generate a clean, concise conversation title from the first user message."""
        first_line = content.splitlines()[0].strip() if content else ""
        cleaned = re.sub(r"^[#>*`\-\s]+", "", first_line)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        if not cleaned:
            return "Learning Chat"
        if len(cleaned) <= 45:
            return cleaned
        trimmed = cleaned[:45].rsplit(" ", 1)[0].strip()
        if len(trimmed) < 12:
            trimmed = cleaned[:45].strip()
        return f"{trimmed}..."

    def send_message_detailed(
        self,
        conversation_id: int,
        user_id: int,
        content: str,
        document_id: Optional[int] = None,
    ) -> tuple[
        ConversationMessage,
        ConversationMessage,
        Optional[ActionProposal],
        Optional[dict[str, Any]],
    ]:
        """Record user message, dispatch AI dialogue, and return message, proposal, and planning quiz."""
        conv = self._verify_ownership(conversation_id, user_id)

        if not content or not content.strip():
            raise EmptyFieldError("Message content cannot be empty.")
        clean_content = content.strip()

        # 1. Retrieve prior conversation history without prematurely persisting user_msg
        prior_messages = self._repo.get_messages_by_conversation_id(conversation_id)
        bounded_history = prior_messages[-self._MAX_CONTEXT_MESSAGES :]

        # 2. Construct ChatMessage dialogue with system instructions and user context
        user_context = self._build_user_context(user_id)
        effective_system_prompt = self._system_prompt
        if user_context:
            effective_system_prompt = f"{effective_system_prompt}\n\n{user_context}"

        # Analyze & inject structured document context when attached or clearly referenced
        target_doc = self._resolve_target_document(user_id, clean_content, document_id)
        user_profile: Optional[LearningProfile] = (
            self._profile_repo.get_profile(user_id) if self._profile_repo is not None else None
        )
        doc_analysis = None
        if target_doc is not None:
            prior_user_msgs = [m.content for m in bounded_history if m.role == "user"]
            doc_analysis = analyze_document_for_planning(
                target_doc,
                profile=user_profile,
                user_message=clean_content,
                prior_user_messages=prior_user_msgs,
            )
            doc_prompt_block = format_document_analysis_for_prompt(
                target_doc,
                doc_analysis,
                max_excerpt_chars=self._MAX_DOCUMENT_EXCERPT_CHARS,
            )
            effective_system_prompt = f"{effective_system_prompt}\n\n{doc_prompt_block}"

        planning_directives = self._build_planning_directives(
            clean_content=clean_content,
            bounded_history=bounded_history,
            profile=user_profile,
            has_structured_doc=target_doc is not None,
        )
        if planning_directives:
            effective_system_prompt = f"{effective_system_prompt}\n\n{planning_directives}"

        dialogue: list[ChatMessage] = [
            ChatMessage(role="system", content=effective_system_prompt)
        ]
        for m in bounded_history:
            dialogue.append(ChatMessage(role=m.role, content=m.content))
        dialogue.append(ChatMessage(role="user", content=clean_content))

        # 3. Call AI Service before committing turn messages so failures leave no half-turns
        ai_response = self._ai.chat(messages=dialogue)
        raw_reply = ai_response.content or ""

        # 4. Extract any action proposals or planning questionnaires embedded in the AI response
        cleaned_content, proposal_data = self._extract_action_proposal(raw_reply)
        cleaned_content, planning_questions = self._extract_planning_questions(cleaned_content)

        if (
            self._action_service is not None
            and self._needs_roadmap_proposal_followup(
                clean_content=clean_content,
                bounded_history=bounded_history,
                cleaned_reply=cleaned_content,
                proposal_data=proposal_data,
                planning_questions=planning_questions,
            )
        ):
            synthesized = self._synthesize_roadmap_proposal(
                user_message=clean_content,
                bounded_history=bounded_history,
                assistant_preview=cleaned_content,
                user_context=user_context,
            )
            if synthesized is not None:
                proposal_data = synthesized
                cleaned_content = self._strip_deferred_proposal_prompt(cleaned_content)

        if proposal_data is not None:
            cleaned_content = self._strip_unparsed_proposal_fence(cleaned_content)
            proposal_data = self._normalize_roadmap_proposal(
                proposal_data=proposal_data,
                clean_content=clean_content,
                bounded_history=bounded_history,
            )

        proposed_actions: list[ProposedAction] = []
        if proposal_data and self._action_service is not None:
            raw_actions = proposal_data.get("actions", [])
            for a in raw_actions:
                if not isinstance(a, dict) or "tool" not in a:
                    continue
                params = dict(a.get("parameters", {}) or {})
                if (
                    a["tool"] == "generate_journey_from_document"
                    and doc_analysis is not None
                    and "preview_sections" not in params
                ):
                    params["preview_sections"] = [
                        {
                            "title": p.title,
                            "topics": [t.title for t in p.topics] + [pr.title for pr in p.projects],
                        }
                        for p in doc_analysis.extracted.phases
                    ]
                proposed_actions.append(
                    ProposedAction(
                        tool=a["tool"],
                        parameters=params,
                        description=a.get("description", ""),
                        is_destructive=bool(a.get("is_destructive", False)),
                    )
                )

        if not cleaned_content.strip():
            if proposed_actions:
                proposal_title = str(proposal_data.get("title") or "Roadmap Update").strip() if proposal_data else "Roadmap Update"
                cleaned_content = (
                    f"I prepared an action plan: {proposal_title}. "
                    "Please review and approve or decline it below."
                )
            elif planning_questions:
                cleaned_content = (
                    "Please answer these quick planning questions so I can build a personalized roadmap for you."
                )
            else:
                raise AIProviderError(
                    "AI returned an empty response. Please try sending your message again."
                )

        # 5. Persist user message now that the AI turn succeeded
        user_msg = ConversationMessage(
            conversation_id=conversation_id,
            role="user",
            content=clean_content,
        )
        saved_user_msg = self._repo.add_message(user_msg)

        # 6. Persist assistant reply BEFORE creating proposal so proposal timestamp stays after reply
        assistant_msg = ConversationMessage(
            conversation_id=conversation_id,
            role="assistant",
            content=cleaned_content,
        )
        saved_assistant_msg = self._repo.add_message(assistant_msg)

        proposal: Optional[ActionProposal] = None
        if proposed_actions and self._action_service is not None and proposal_data is not None:
            proposal = self._action_service.create_proposal(
                conversation_id=conversation_id,
                user_id=user_id,
                title=proposal_data.get("title", "Proposed Actions"),
                actions=proposed_actions,
            )

        # 7. Auto-generate title if still default ("New Conversation" or "New Chat")
        if conv.title.strip().lower() in self._DEFAULT_TITLES:
            conv.update_title(self._build_auto_title(clean_content))
        else:
            conv.updated_at = datetime.now(timezone.utc)
        self._repo.update_conversation(conv)

        return saved_user_msg, saved_assistant_msg, proposal, planning_questions

    @staticmethod
    def _extract_schedule_constraints(
        user_texts: list[str],
    ) -> tuple[Optional[str], Optional[str]]:
        """Extract explicit weekly hours/availability and timeline duration from user messages."""
        combined = " ".join(t for t in user_texts if t).strip()
        if not combined:
            return None, None

        weekly_schedule: Optional[str] = None
        dur_schedule: Optional[str] = None

        hours_explicit = re.search(
            r"\b(\d+(?:\.\d+)?(?:\s*[-–to]+\s*\d+(?:\.\d+)?)?)\s*(?:hours?|hrs?)\s*(?:/|per\s+)?(week|weekly|day|daily)\b",
            combined,
            re.IGNORECASE,
        )
        if hours_explicit:
            unit = hours_explicit.group(2).lower()
            suffix = "hours/day" if unit.startswith("day") else "hours/week"
            weekly_schedule = f"{hours_explicit.group(1).strip()} {suffix}"
        else:
            bare_hours = re.search(
                r"\b(\d+(?:\.\d+)?(?:\s*[-–to]+\s*\d+(?:\.\d+)?)?)\s*(?:hours?|hrs?)\b",
                combined,
                re.IGNORECASE,
            )
            if bare_hours:
                weekly_schedule = f"{bare_hours.group(1).strip()} hours/week"

        timeline_match = re.search(
            r"\b(\d+(?:\s*[-–to]+\s*\d+)?\s*(?:weeks?|months?|days?))\b",
            combined,
            re.IGNORECASE,
        )
        if timeline_match:
            dur_schedule = " ".join(timeline_match.group(1).split())

        return weekly_schedule, dur_schedule

    @classmethod
    def _build_planning_directives(
        cls,
        *,
        clean_content: str,
        bounded_history: list[ConversationMessage],
        profile: Optional[LearningProfile],
        has_structured_doc: bool,
    ) -> str:
        """Build deterministic runtime grounding & planning rules for roadmap conversations."""
        all_texts = [m.content for m in bounded_history] + [clean_content]
        joined_lower = " ".join(all_texts).lower()
        is_roadmap_context = any(
            kw in joined_lower
            for kw in (
                "roadmap",
                "journey",
                "learning plan",
                "study plan",
                "career",
                "hours",
                "planning questions",
            )
        )
        if not is_roadmap_context:
            return ""

        user_texts = [m.content for m in bounded_history if m.role == "user"] + [clean_content]
        weekly_sched, duration = cls._extract_schedule_constraints(user_texts)

        confirmed_items = list(profile.confirmed_items) if profile is not None else []
        has_confirmed_bg = any(
            i.category in {"experience", "project", "education", "skill", "technology", "language", "knowledge"}
            for i in confirmed_items
        )
        saved_goals = [
            i.name for i in confirmed_items if i.category == "goal" and i.status not in {"completed", "paused"}
        ]

        directives: list[str] = ["### Runtime Personalization & Planning Directives:"]
        if has_confirmed_bg:
            directives.append(
                "- Confirmed experience/skills exist in the Verified Personal Knowledge Profile above; "
                "reuse them directly instead of asking the user to re-enter already-verified details."
            )
        else:
            directives.append(
                "- No confirmed background, certificates, projects, or skills are verified in the profile; "
                "NEVER fabricate any—ask only what is missing."
            )

        if saved_goals and not has_structured_doc:
            directives.append(
                f"- Historical profile goals exist ({', '.join(saved_goals[:3])}) ONLY as non-binding context: "
                "if the user has not explicitly confirmed or requested their target career goal in this conversation, "
                "ask what career goal/role they want to target instead of assuming. If the user explicitly names a different goal, "
                "follow the user's explicit chat goal exclusively."
            )

        if weekly_sched or duration:
            parts = []
            if weekly_sched:
                parts.append(f"weekly availability: {weekly_sched}")
            if duration:
                parts.append(f"timeline: {duration}")
            directives.append(
                f"- Explicit user schedule constraints ({', '.join(parts)}): ensure the journey's "
                "weekly_study_schedule, estimated_duration, phase count, and project scope are strictly realistic for this time budget."
            )

        return "\n".join(directives)

    @classmethod
    def _normalize_roadmap_proposal(
        cls,
        *,
        proposal_data: dict[str, Any],
        clean_content: str,
        bounded_history: list[ConversationMessage],
    ) -> dict[str, Any]:
        """Backfill explicit user schedule constraints onto create_journey actions when omitted."""
        user_texts = [m.content for m in bounded_history if m.role == "user"] + [clean_content]
        weekly_sched, duration = cls._extract_schedule_constraints(user_texts)
        if not weekly_sched and not duration:
            return proposal_data

        raw_actions = proposal_data.get("actions")
        if not isinstance(raw_actions, list):
            return proposal_data

        updated_actions: list[Any] = []
        for action in raw_actions:
            if isinstance(action, dict) and action.get("tool") == "create_journey":
                params = dict(action.get("parameters") or {})
                if weekly_sched and not str(params.get("weekly_study_schedule") or "").strip():
                    params["weekly_study_schedule"] = weekly_sched
                if duration and not str(params.get("estimated_duration") or "").strip():
                    params["estimated_duration"] = duration
                action_copy = dict(action)
                action_copy["parameters"] = params
                updated_actions.append(action_copy)
            else:
                updated_actions.append(action)

        normalized = dict(proposal_data)
        normalized["actions"] = updated_actions
        return normalized

    @staticmethod
    def _strip_unparsed_proposal_fence(reply: str) -> str:
        """Remove any leftover broken ```proposal fence so raw JSON never renders in chat."""
        cleaned = re.sub(
            r"```(?:proposal|json)?\s*\{\s*[\"']action_proposal[\"'][\s\S]*?(?:```|$)",
            "",
            reply,
            flags=re.IGNORECASE,
        ).strip()
        return cleaned

    @staticmethod
    def _needs_roadmap_proposal_followup(
        *,
        clean_content: str,
        bounded_history: list[ConversationMessage],
        cleaned_reply: str,
        proposal_data: Optional[dict[str, Any]],
        planning_questions: Optional[dict[str, Any]],
    ) -> bool:
        """Detect when an AI reply deferred/omitted an expected create_journey proposal block."""
        if proposal_data is not None or planning_questions is not None:
            return False

        lower_user = clean_content.lower()
        lower_reply = cleaned_reply.lower()

        # Catch broken/malformed ```proposal blocks that failed initial JSON parsing
        if "```proposal" in lower_reply or '"action_proposal"' in lower_reply or "'action_proposal'" in lower_reply:
            return True

        # Did the AI explicitly defer emitting the proposal (e.g. "Shall I proceed?", "`proposal` block")?
        ai_deferred_proposal = any(
            phrase in lower_reply
            for phrase in (
                "shall i proceed",
                "ready to generate your journey",
                "ready to create your journey",
                "inside a `proposal` block",
                "inside a proposal block",
                "if yes, i'll generate it",
                "would you like me to generate",
                "would you like me to create",
            )
        )
        if ai_deferred_proposal:
            return True

        # Did the user submit planning questionnaire answers without getting a proposal?
        if "answers to your planning questions" in lower_user:
            return True

        # Did the user reply affirmatively to generate/proceed after a roadmap assistant turn?
        affirmative = bool(
            re.match(
                r"^(?:yes|yeah|yep|sure|ok|okay|please|go ahead|proceed|generate|create|build|start)\b",
                lower_user,
            )
        )
        if affirmative and bounded_history:
            last_assistant = next(
                (m.content.lower() for m in reversed(bounded_history) if m.role == "assistant"),
                "",
            )
            if any(
                kw in last_assistant
                for kw in ("roadmap", "journey", "proposal", "shall i proceed", "ready to generate")
            ):
                return True

        return False

    @staticmethod
    def _strip_deferred_proposal_prompt(cleaned_reply: str) -> str:
        """Remove redundant 'Shall I proceed?' trailer when a proposal was synthesized."""
        lines = cleaned_reply.splitlines()
        cut_index: Optional[int] = None
        for idx, line in enumerate(lines):
            lower = line.lower()
            if any(
                marker in lower
                for marker in (
                    "ready to generate your journey",
                    "shall i proceed",
                    "if yes, i'll generate it",
                    "proposal block",
                )
            ):
                cut_index = idx
                break
        if cut_index is not None:
            trimmed = "\n".join(lines[:cut_index]).rstrip(" -\n\t")
            if trimmed:
                return trimmed
        return cleaned_reply

    def _synthesize_roadmap_proposal(
        self,
        *,
        user_message: str,
        bounded_history: list[ConversationMessage],
        assistant_preview: str,
        user_context: str,
    ) -> Optional[dict[str, Any]]:
        """Run a compact JSON-only synthesis pass when the primary reply omitted ```proposal."""
        if self._action_service is None:
            return None

        recent_turns = "\n".join(
            f"{m.role.upper()}: {self._trim_context_text(m.content, 700)}"
            for m in bounded_history[-6:]
        )
        synthesis_system = (
            "You output ONLY a single ```proposal JSON block with NO extra conversational prose.\n"
            "Emit valid JSON matching:\n"
            "```proposal\n"
            "{\n"
            '  "action_proposal": {\n'
            '    "title": "<Concise roadmap title>",\n'
            '    "actions": [\n'
            "      {\n"
            '        "tool": "create_journey",\n'
            '        "description": "Create structured learning roadmap",\n'
            '        "parameters": {\n'
            '          "title": "<Journey Title>",\n'
            '          "description": "<1-sentence overview>",\n'
            '          "estimated_duration": "<e.g. 12 weeks>",\n'
            '          "weekly_study_schedule": "<e.g. 20 hrs/week>",\n'
            '          "target_skills": ["<Skill 1>", "<Skill 2>"],\n'
            '          "sections": [\n'
            "            {\n"
            '              "title": "Phase 1: <Title>",\n'
            '              "duration": "Weeks 1-3",\n'
            '              "topics": [\n'
            '                {"title": "<Module Title>", "item_type": "module", "description": "<1-sentence summary>", "objectives": ["<Objective>"], "note": "<Concise practice task>"}\n'
            "              ]\n"
            "            }\n"
            "          ]\n"
            "        },\n"
            '        "is_destructive": false\n'
            "      }\n"
            "    ]\n"
            "  }\n"
            "}\n"
            "```\n"
            "Keep 3-5 focused phases, 3-4 items per phase, concise strings (< 200 chars)."
        )
        synthesis_user = (
            f"Verified User Context:\n{self._trim_context_text(user_context, 3000)}\n\n"
            f"Conversation turns:\n{recent_turns}\nUSER: {user_message}\n\n"
            f"Assistant roadmap summary:\n{self._trim_context_text(assistant_preview, 1800)}\n\n"
            "Rules: Follow the user's explicitly stated career goal in conversation strictly over profile goals; "
            "match estimated_duration, weekly_study_schedule, and project workload realistically; never fabricate missing credentials.\n"
            "Convert this into the exact ```proposal JSON block now."
        )
        try:
            synth_resp = self._ai.chat(
                messages=[
                    ChatMessage(role="system", content=synthesis_system),
                    ChatMessage(role="user", content=synthesis_user),
                ],
                temperature=0.3,
            )
            _, proposal_data = self._extract_action_proposal(synth_resp.content or "")
            return proposal_data
        except Exception:
            return None

    def _extract_action_proposal(self, content: str) -> tuple[str, Optional[dict[str, Any]]]:
        """Extract action_proposal block from response content and return cleaned message text."""
        return self._extract_json_block(content, "action_proposal")

    def _extract_planning_questions(self, content: str) -> tuple[str, Optional[dict[str, Any]]]:
        """Extract and normalize planning_questions MCQ questionnaire from response content."""
        cleaned, raw_block = self._extract_json_block(content, "planning_questions")
        if not isinstance(raw_block, dict):
            return cleaned, None

        raw_questions = raw_block.get("questions")
        if not isinstance(raw_questions, list):
            return cleaned, None

        normalized_questions: list[dict[str, Any]] = []
        for idx, item in enumerate(raw_questions):
            if not isinstance(item, dict):
                continue
            question_text = str(item.get("question", "")).strip()
            if not question_text:
                continue

            raw_options = item.get("options")
            if not isinstance(raw_options, list):
                continue

            concrete_options: list[str] = []
            for opt in raw_options:
                opt_str = str(opt).strip()
                if not opt_str:
                    continue
                lower_opt = opt_str.lower()
                if lower_opt == "other" or lower_opt.startswith("other (") or lower_opt.startswith("other:"):
                    continue
                if opt_str not in concrete_options:
                    concrete_options.append(opt_str)

            if not concrete_options:
                continue

            final_options = concrete_options[:4] + ["Other"]
            q_id = str(item.get("id") or f"q{idx + 1}").strip() or f"q{idx + 1}"
            normalized_questions.append(
                {
                    "id": q_id,
                    "question": question_text,
                    "options": final_options,
                    "allows_other": True,
                }
            )

        if not normalized_questions:
            return cleaned, None

        return cleaned, {
            "title": str(raw_block.get("title") or "Quick Planning Questions").strip()
            or "Quick Planning Questions",
            "description": str(
                raw_block.get("description")
                or "Answer these quick questions so I can build a personalized roadmap for you."
            ).strip(),
            "questions": normalized_questions,
        }

    def _extract_json_block(self, content: str, key: str) -> tuple[str, Optional[dict[str, Any]]]:
        """Extract a top-level `{key: {...}}` JSON block (with optional markdown fences)."""
        kw_pos = content.find(f'"{key}"')
        if kw_pos == -1:
            kw_pos = content.find(f"'{key}'")

        if kw_pos != -1:
            raw_json, json_start, json_end = self._find_balanced_json(content, kw_pos)
            if raw_json:
                try:
                    parsed = json.loads(raw_json)
                    if isinstance(parsed, dict) and key in parsed and isinstance(parsed[key], dict):
                        remove_start = json_start
                        remove_end = json_end

                        prefix = content[:remove_start]
                        fence_match = re.search(r"```(?:json|proposal|planning_questions)?\s*$", prefix)
                        if fence_match:
                            remove_start = fence_match.start()

                        suffix = content[remove_end:]
                        close_fence_match = re.match(r"^\s*```", suffix)
                        if close_fence_match:
                            remove_end = remove_end + close_fence_match.end()

                        cleaned = (content[:remove_start] + content[remove_end:]).strip()
                        cleaned = re.sub(
                            r"```(?:json|proposal|planning_questions)?\s*```", "", cleaned
                        ).strip()
                        return cleaned, parsed[key]
                except json.JSONDecodeError:
                    pass

        code_block_pattern = (
            rf"```(?:json|proposal|planning_questions)?\s*(\{{\s*[\"']{re.escape(key)}[\"'][\s\S]*?\}})\s*```"
        )
        match = re.search(code_block_pattern, content)
        if match:
            raw_json = match.group(1)
            for candidate in (raw_json, self._repair_json_brackets(raw_json)):
                if not candidate:
                    continue
                try:
                    parsed = json.loads(candidate)
                    if isinstance(parsed, dict) and key in parsed and isinstance(parsed[key], dict):
                        cleaned = re.sub(code_block_pattern, "", content).strip()
                        return cleaned, parsed[key]
                except json.JSONDecodeError:
                    continue

        fenced_partial_pattern = (
            rf"```(?:json|proposal|planning_questions)?\s*(\{{\s*[\"']{re.escape(key)}[\"'][\s\S]*?)(?:```|$)"
        )
        partial_match = re.search(fenced_partial_pattern, content)
        if partial_match:
            repaired = self._repair_json_brackets(partial_match.group(1))
            if repaired:
                try:
                    parsed = json.loads(repaired)
                    if isinstance(parsed, dict) and key in parsed and isinstance(parsed[key], dict):
                        cleaned = (
                            content[: partial_match.start()] + content[partial_match.end() :]
                        ).strip()
                        return cleaned, parsed[key]
                except json.JSONDecodeError:
                    pass

        return content.strip(), None

    @staticmethod
    def _repair_json_brackets(raw: str) -> Optional[str]:
        """Conservatively repair minor bracket/brace typos (e.g. `]` vs `}`) inside fenced JSON blocks."""
        if not raw or not raw.lstrip().startswith("{"):
            return None

        out: list[str] = []
        stack: list[str] = []
        in_string = False
        escape = False
        closing_for = {"{": "}", "[": "]"}

        for ch in raw:
            if escape:
                out.append(ch)
                escape = False
                continue
            if ch == "\\" and in_string:
                out.append(ch)
                escape = True
                continue
            if ch == '"':
                out.append(ch)
                in_string = not in_string
                continue
            if not in_string:
                if ch in "{[":
                    stack.append(ch)
                    out.append(ch)
                    continue
                if ch in "}]":
                    if stack:
                        expected_close = closing_for[stack.pop()]
                        out.append(expected_close)
                        continue
            out.append(ch)

        if in_string:
            return None
        while stack:
            out.append(closing_for[stack.pop()])

        repaired = re.sub(r",(\s*[}\]])", r"\1", "".join(out))
        return repaired

    @staticmethod
    def _find_balanced_json(text: str, start_index: int) -> tuple[Optional[str], int, int]:
        """Find balanced JSON object containing start_index.
        Returns (json_str, start_pos, end_pos) or (None, -1, -1)."""
        brace_start = text.rfind("{", 0, start_index + 1)
        if brace_start == -1:
            brace_start = text.find("{", start_index)
            if brace_start == -1:
                return None, -1, -1

        depth = 0
        in_string = False
        escape = False

        for i in range(brace_start, len(text)):
            char = text[i]
            if escape:
                escape = False
                continue
            if char == "\\":
                if in_string:
                    escape = True
                continue
            if char == '"':
                in_string = not in_string
                continue
            if not in_string:
                if char == "{":
                    depth += 1
                elif char == "}":
                    depth -= 1
                    if depth == 0:
                        return text[brace_start : i + 1], brace_start, i + 1
        return None, -1, -1

    def _verify_ownership(self, conversation_id: int, user_id: int) -> Conversation:
        """Ensure the conversation exists and belongs to the requested user."""
        if conversation_id <= 0:
            raise InvalidIdError("Conversation ID must be a positive integer.")
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")

        conv = self._repo.get_conversation_by_id(conversation_id)
        if conv is None:
            raise ConversationNotFoundError(
                f"Conversation with ID {conversation_id} not found."
            )
        if conv.user_id != user_id:
            raise ConversationAccessDeniedError(
                f"User {user_id} does not have access to conversation {conversation_id}."
            )
        return conv
