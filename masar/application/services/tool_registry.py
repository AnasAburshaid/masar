"""Centralized registry for controlled AI tools."""

from dataclasses import dataclass
from typing import Any, Callable, NamedTuple

from masar.application.services.journey_service import JourneyService
from masar.application.services.learning_objective_service import LearningObjectiveService
from masar.application.services.note_service import NoteService
from masar.application.services.profile_service import ProfileService
from masar.application.services.progress_service import ProgressService
from masar.application.services.project_requirement_service import ProjectRequirementService
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.exceptions.action import (
    ActionExecutionError,
    InvalidActionParametersError,
    UnknownToolError,
)
from masar.domain.models.journey import Journey
from masar.domain.models.project_details import ProjectDetails
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic


def _fit_text(raw: Any, max_len: int) -> str:
    """Trim AI-generated titles/descriptions cleanly within domain character bounds."""
    text = str(raw).strip() if raw is not None else ""
    if len(text) <= max_len:
        return text
    cutoff = max(1, max_len - 1)
    truncated = text[:cutoff].rstrip()
    if " " in truncated and len(truncated) > max_len // 2:
        truncated = truncated.rsplit(" ", 1)[0].rstrip()
    return f"{truncated}…"


class ServicesBundle(NamedTuple):
    """Bundle containing all application services required for tool execution."""

    journey_service: JourneyService
    section_service: SectionService
    topic_service: TopicService
    note_service: NoteService
    progress_service: ProgressService
    profile_service: ProfileService | None = None
    learning_objective_service: LearningObjectiveService | None = None
    project_requirement_service: ProjectRequirementService | None = None
    journey_structure_service: Any | None = None


@dataclass(frozen=True)
class ToolDefinition:
    """Metadata and execution handler for an individual AI tool."""

    name: str
    description: str
    parameters_schema: dict[str, Any]
    required_parameters: list[str]
    is_destructive: bool
    handler: Callable[[ServicesBundle, int, dict[str, Any]], dict[str, Any]]


def _handle_generate_journey_from_document(
    s: ServicesBundle, u: int, p: dict[str, Any]
) -> dict[str, Any]:
    """Generate and persist a full structured journey from an uploaded document preserving all details."""
    structure_svc = s.journey_structure_service
    if structure_svc is None:
        raise ActionExecutionError(
            "Journey structure service is not configured for document-based generation."
        )
    doc_id = _parse_int_id(p["document_id"], "document_id")
    extra_instructions = str(p.get("extra_instructions") or "").strip()
    detail = structure_svc.generate_and_persist_from_document(
        document_id=doc_id,
        user_id=u,
        extra_instructions=extra_instructions,
    )
    journey = detail.journey
    return {
        "id": journey.id,
        "journey": {
            "id": journey.id,
            "user_id": journey.user_id,
            "title": journey.title,
            "description": journey.description,
            "estimated_duration": journey.estimated_duration,
            "weekly_study_schedule": journey.weekly_study_schedule,
            "created_at": journey.created_at.isoformat(),
        },
        "sections": [
            {
                "id": sec.section.id,
                "journey_id": sec.section.journey_id,
                "title": sec.section.title,
                "order": sec.section.order,
                "duration": sec.section.duration,
                "topics": [
                    {
                        "id": item.topic.id,
                        "section_id": item.topic.section_id,
                        "title": item.topic.title,
                        "item_type": item.topic.item_type,
                        "order": item.topic.order,
                        "is_completed": item.topic.is_completed,
                    }
                    for item in sec.items
                ],
            }
            for sec in detail.sections
        ],
    }


def _handle_create_journey(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    """Create a journey and optionally populate enriched sections, topics, objectives, requirements, and notes."""
    journey = s.journey_service.create_journey(
        title=_fit_text(p["title"], Journey.MAX_TITLE_LENGTH),
        description=_fit_text(p.get("description", ""), Journey.MAX_DESCRIPTION_LENGTH),
        user_id=u,
        goals=_coerce_str_list(p.get("goals")),
        expected_outcomes=_coerce_str_list(p.get("expected_outcomes")),
        estimated_duration=_fit_text(p.get("estimated_duration", ""), Journey.MAX_DURATION_LENGTH),
        weekly_study_schedule=_fit_text(p.get("weekly_study_schedule", ""), Journey.MAX_SCHEDULE_LENGTH),
        target_skills=_coerce_str_list(p.get("target_skills")),
    )
    journey_id = journey.id or 1
    created_sections: list[dict[str, Any]] = []

    raw_sections = p.get("sections")
    try:
        if isinstance(raw_sections, list):
            for sec_idx, sec_item in enumerate(raw_sections, start=1):
                if not isinstance(sec_item, dict):
                    continue
                sec_title = _fit_text(sec_item.get("title", ""), Section.MAX_TITLE_LENGTH)
                if not sec_title:
                    continue
                raw_sec_order = sec_item.get("order")
                sec_order = (
                    int(raw_sec_order)
                    if isinstance(raw_sec_order, int) and not isinstance(raw_sec_order, bool) and raw_sec_order >= 0
                    else sec_idx
                )
                section = s.section_service.create_section(
                    journey_id=journey_id,
                    title=sec_title,
                    user_id=u,
                    order=sec_order,
                    duration=_fit_text(sec_item.get("duration", ""), Section.MAX_DURATION_LENGTH),
                    why_it_matters=_fit_text(sec_item.get("why_it_matters", ""), Section.MAX_WHY_LENGTH),
                    learning_objectives=_coerce_str_list(sec_item.get("learning_objectives")),
                    recommended_priorities=_coerce_str_list(sec_item.get("recommended_priorities")),
                )
                section_id = section.id or 1
                created_topics: list[dict[str, Any]] = []

                raw_topics = sec_item.get("topics")
                if isinstance(raw_topics, list):
                    for top_idx, top_item in enumerate(raw_topics, start=1):
                        if isinstance(top_item, str):
                            top_title = _fit_text(top_item, Topic.MAX_TITLE_LENGTH)
                            item_type = "topic"
                            top_order = top_idx
                            top_desc = ""
                            project_details: ProjectDetails | None = None
                            raw_note = None
                            raw_notes = None
                            raw_objectives = None
                            raw_requirements = None
                        elif isinstance(top_item, dict):
                            top_title = _fit_text(
                                top_item.get("title", ""), Topic.MAX_TITLE_LENGTH
                            )
                            raw_type = str(top_item.get("item_type", "topic")).strip().lower()
                            item_type = raw_type if raw_type in Topic.VALID_ITEM_TYPES else "topic"
                            raw_top_order = top_item.get("order")
                            top_order = (
                                int(raw_top_order)
                                if isinstance(raw_top_order, int)
                                and not isinstance(raw_top_order, bool)
                                and raw_top_order >= 0
                                else top_idx
                            )
                            top_desc = _fit_text(
                                top_item.get("description", ""), Topic.MAX_DESCRIPTION_LENGTH
                            )
                            raw_pd = top_item.get("project_details")
                            project_details = (
                                ProjectDetails(
                                    description=_fit_text(raw_pd.get("description", ""), 2000),
                                    objectives=_coerce_str_list(raw_pd.get("objectives")) or [],
                                    deliverables=_coerce_str_list(raw_pd.get("deliverables")) or [],
                                    technologies=_coerce_str_list(raw_pd.get("technologies")) or [],
                                )
                                if item_type == "project" and isinstance(raw_pd, dict)
                                else None
                            )
                            raw_note = top_item.get("note")
                            raw_notes = top_item.get("notes")
                            raw_objectives = top_item.get("objectives")
                            raw_requirements = top_item.get("requirements")
                        else:
                            continue

                        if not top_title:
                            continue

                        topic = s.topic_service.create_topic(
                            section_id=section_id,
                            title=top_title,
                            user_id=u,
                            item_type=item_type,
                            order=top_order,
                            description=top_desc,
                            project_details=project_details,
                        )
                        topic_id = topic.id or 1

                        if s.learning_objective_service is not None and isinstance(raw_objectives, list) and not topic.is_project:
                            for o_idx, obj in enumerate(raw_objectives, start=1):
                                desc = obj if isinstance(obj, str) else (obj.get("description") if isinstance(obj, dict) else "")
                                cleaned_obj = _fit_text(desc, 1000)
                                if cleaned_obj:
                                    s.learning_objective_service.create_objective(
                                        topic_id=topic_id,
                                        description=cleaned_obj,
                                        order=o_idx,
                                        user_id=u,
                                    )

                        if s.project_requirement_service is not None and isinstance(raw_requirements, list) and topic.is_project:
                            for r_idx, req in enumerate(raw_requirements, start=1):
                                if isinstance(req, str):
                                    r_desc, r_type = req, "requirement"
                                elif isinstance(req, dict):
                                    r_desc = req.get("description", "")
                                    r_type = str(req.get("requirement_type", "requirement")).strip().lower()
                                else:
                                    continue
                                cleaned_req = _fit_text(r_desc, 1000)
                                if cleaned_req:
                                    s.project_requirement_service.create_requirement(
                                        topic_id=topic_id,
                                        description=cleaned_req,
                                        requirement_type=r_type if r_type in ("requirement", "deliverable") else "requirement",
                                        order=r_idx,
                                        user_id=u,
                                    )

                        notes_to_add: list[str] = []
                        if isinstance(raw_note, str) and raw_note.strip():
                            notes_to_add.append(raw_note.strip())
                        if isinstance(raw_notes, list):
                            for n in raw_notes:
                                if isinstance(n, str) and n.strip():
                                    notes_to_add.append(n.strip())

                        for note_content in notes_to_add:
                            s.note_service.create_note(
                                topic_id=topic_id,
                                content=note_content,
                                user_id=u,
                            )

                        created_topics.append(
                            {
                                "id": topic.id,
                                "section_id": topic.section_id,
                                "title": topic.title,
                                "item_type": topic.item_type,
                                "order": topic.order,
                                "is_completed": topic.is_completed,
                            }
                        )

                created_sections.append(
                    {
                        "id": section.id,
                        "journey_id": section.journey_id,
                        "title": section.title,
                        "order": section.order,
                        "duration": section.duration,
                        "topics": created_topics,
                    }
                )
    except Exception:
        # Clean up partially created journey tree so failed proposals leave zero orphan data
        s.journey_service.delete_journey(journey_id=journey_id, user_id=u)
        raise

    result: dict[str, Any] = {
        "id": journey.id,
        "title": journey.title,
        "description": journey.description,
    }
    if created_sections:
        result["sections"] = created_sections
    return {"journey": result}


def _parse_int_id(raw: Any, field_name: str = "id") -> int:
    """Parse an integer ID, tolerating string values with a leading '#' (e.g. '#65')."""
    if isinstance(raw, bool):
        raise InvalidActionParametersError(f"Parameter '{field_name}' must be an integer, not a boolean.")
    if isinstance(raw, int):
        return raw
    if isinstance(raw, str):
        cleaned = raw.strip().lstrip("#").strip()
        if cleaned.isdigit() or (cleaned.startswith("-") and cleaned[1:].isdigit()):
            return int(cleaned)
    raise InvalidActionParametersError(f"Parameter '{field_name}' must be a valid integer ID (got {raw!r}).")


def _handle_delete_journey(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    jid = _parse_int_id(p["journey_id"], "journey_id")
    s.journey_service.delete_journey(journey_id=jid, user_id=u)
    return {"deleted": True, "journey_id": jid}


def _handle_delete_section(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    sid = _parse_int_id(p["section_id"], "section_id")
    s.section_service.delete_section(section_id=sid, user_id=u)
    return {"deleted": True, "section_id": sid}


def _handle_delete_topic(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    tid = _parse_int_id(p["topic_id"], "topic_id")
    s.topic_service.delete_topic(topic_id=tid, user_id=u)
    return {"deleted": True, "topic_id": tid}


def _handle_delete_note(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    nid = _parse_int_id(p["note_id"], "note_id")
    s.note_service.delete_note(note_id=nid, user_id=u)
    return {"deleted": True, "note_id": nid}


def _require_profile_service(s: ServicesBundle) -> ProfileService:
    if s.profile_service is None:
        raise ActionExecutionError("Profile service is not configured for tool execution.")
    return s.profile_service


def _coerce_str_list(raw: Any) -> list[str] | None:
    if raw is None:
        return None
    if isinstance(raw, list):
        return [str(item).strip() for item in raw if str(item).strip()]
    if isinstance(raw, str):
        return [part.strip() for part in raw.split(",") if part.strip()]
    return None


def _optional_trimmed(raw: Any) -> str | None:
    if raw is None:
        return None
    text = str(raw).strip()
    return text or None


def _handle_get_profile(s: ServicesBundle, u: int, _p: dict[str, Any]) -> dict[str, Any]:
    ps = _require_profile_service(s)
    profile = ps.get_profile(user_id=u)
    return {
        "profile": {
            "bio": profile.bio,
            "items": [
                {
                    "id": item.id,
                    "name": item.name,
                    "category": item.category,
                    "level": item.level,
                    "description": item.description,
                    "duration": item.duration,
                    "tools_used": list(item.tools_used),
                    "is_confirmed": item.is_confirmed,
                }
                for item in profile.items
            ],
        }
    }


def _handle_add_profile_item(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    ps = _require_profile_service(s)
    raw_level = _optional_trimmed(p.get("level"))
    source_id_raw = p.get("source_id")
    source_id = (
        _parse_int_id(source_id_raw, "source_id")
        if source_id_raw is not None and str(source_id_raw).strip()
        else None
    )
    raw_source = _optional_trimmed(p.get("source_type"))
    if raw_source and raw_source.lower() in {"conversation", "document", "manual"}:
        source_type = raw_source.lower()
    else:
        source_type = "document" if source_id is not None else "conversation"
    highlights_raw = p.get("highlights")
    highlights = _coerce_str_list(highlights_raw) if highlights_raw is not None else []
    item = ps.add_item(
        user_id=u,
        name=str(p["name"]).strip(),
        category=str(p["category"]).strip().lower(),
        level=raw_level.lower() if raw_level else None,
        description=_optional_trimmed(p.get("description")),
        duration=_optional_trimmed(p.get("duration")),
        tools_used=_coerce_str_list(p.get("tools_used")),
        organization=_optional_trimmed(p.get("organization")),
        role=_optional_trimmed(p.get("role")),
        start_date=_optional_trimmed(p.get("start_date")),
        end_date=_optional_trimmed(p.get("end_date")),
        is_current=bool(p.get("is_current", False)),
        highlights=highlights,
        status=_optional_trimmed(p.get("status")),
        is_confirmed=bool(p.get("is_confirmed", True)),
        source_type=source_type,
        source_id=source_id,
    )
    return {
        "profile_item": {
            "id": item.id,
            "name": item.name,
            "category": item.category,
            "level": item.level,
            "description": item.description,
            "duration": item.duration,
            "tools_used": list(item.tools_used),
            "organization": item.organization,
            "role": item.role,
            "start_date": item.start_date,
            "end_date": item.end_date,
            "is_current": item.is_current,
            "highlights": list(item.highlights),
            "status": item.status,
            "is_confirmed": item.is_confirmed,
        }
    }


def _handle_update_profile_item(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    ps = _require_profile_service(s)
    raw_level = _optional_trimmed(p.get("level"))
    raw_category = _optional_trimmed(p.get("category"))
    is_confirmed_raw = p.get("is_confirmed")
    is_confirmed = bool(is_confirmed_raw) if is_confirmed_raw is not None else None
    is_current_raw = p.get("is_current")
    is_current = bool(is_current_raw) if is_current_raw is not None else None
    highlights_raw = p.get("highlights")
    highlights = _coerce_str_list(highlights_raw) if highlights_raw is not None else None
    item = ps.update_item(
        user_id=u,
        item_id=_parse_int_id(p["item_id"], "item_id"),
        name=_optional_trimmed(p.get("name")),
        category=raw_category.lower() if raw_category else None,
        level=raw_level.lower() if raw_level else None,
        description=_optional_trimmed(p.get("description")),
        duration=_optional_trimmed(p.get("duration")),
        tools_used=_coerce_str_list(p.get("tools_used")) if p.get("tools_used") is not None else None,
        organization=_optional_trimmed(p.get("organization")),
        role=_optional_trimmed(p.get("role")),
        start_date=_optional_trimmed(p.get("start_date")),
        end_date=_optional_trimmed(p.get("end_date")),
        is_current=is_current,
        highlights=highlights,
        status=_optional_trimmed(p.get("status")),
        is_confirmed=is_confirmed,
    )
    return {
        "profile_item": {
            "id": item.id,
            "name": item.name,
            "category": item.category,
            "level": item.level,
            "description": item.description,
            "duration": item.duration,
            "tools_used": list(item.tools_used),
            "organization": item.organization,
            "role": item.role,
            "start_date": item.start_date,
            "end_date": item.end_date,
            "is_current": item.is_current,
            "highlights": list(item.highlights),
            "status": item.status,
            "is_confirmed": item.is_confirmed,
        }
    }


def _handle_confirm_profile_item(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    ps = _require_profile_service(s)
    item = ps.confirm_item(user_id=u, item_id=_parse_int_id(p["item_id"], "item_id"))
    return {
        "profile_item": {
            "id": item.id,
            "name": item.name,
            "category": item.category,
            "is_confirmed": item.is_confirmed,
        }
    }


def _handle_delete_profile_item(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    ps = _require_profile_service(s)
    item_id = _parse_int_id(p["item_id"], "item_id")
    ps.delete_item(user_id=u, item_id=item_id)
    return {"deleted": True, "item_id": item_id}


def _handle_update_profile_bio(s: ServicesBundle, u: int, p: dict[str, Any]) -> dict[str, Any]:
    ps = _require_profile_service(s)
    bio = str(p["bio"]).strip()
    ps.update_bio(user_id=u, bio=bio)
    return {"bio": bio}


def _handle_extract_profile_from_document(
    s: ServicesBundle, u: int, p: dict[str, Any]
) -> dict[str, Any]:
    ps = _require_profile_service(s)
    result = ps.extract_from_document_with_report(
        user_id=u, document_id=_parse_int_id(p["document_id"], "document_id")
    )
    return {
        "extracted_count": len(result.extracted_items),
        "extracted_items": [
            {
                "id": item.id,
                "name": item.name,
                "category": item.category,
                "level": item.level,
                "is_confirmed": item.is_confirmed,
            }
            for item in result.extracted_items
        ],
        "skipped_duplicates": result.skipped_duplicates,
        "ignored_unknown": result.ignored_unknown,
    }


class ToolRegistry:
    """Manages controlled tool definitions and executes actions via application services."""

    def __init__(self) -> None:
        self._tools: dict[str, ToolDefinition] = {}
        self._register_default_tools()

    def register(self, tool: ToolDefinition) -> None:
        """Register a new tool definition."""
        self._tools[tool.name] = tool

    def get_tool(self, name: str) -> ToolDefinition:
        """Retrieve a tool definition by name."""
        if name not in self._tools:
            raise UnknownToolError(f"Unrecognized tool '{name}'. Available: {sorted(self._tools.keys())}")
        return self._tools[name]

    def list_tools(self) -> list[ToolDefinition]:
        """Return all registered tool definitions."""
        return list(self._tools.values())

    def validate_action(self, tool_name: str, parameters: dict[str, Any]) -> None:
        """Validate that a tool exists and parameters satisfy requirements."""
        tool = self.get_tool(tool_name)
        for req in tool.required_parameters:
            if req not in parameters or parameters[req] is None or parameters[req] == "":
                raise InvalidActionParametersError(
                    f"Tool '{tool_name}' is missing required parameter '{req}'."
                )

    def execute(
        self,
        tool_name: str,
        parameters: dict[str, Any],
        user_id: int,
        services: ServicesBundle,
    ) -> dict[str, Any]:
        """Validate and execute a tool via the provided services bundle."""
        self.validate_action(tool_name, parameters)
        tool = self.get_tool(tool_name)
        return tool.handler(services, user_id, parameters)

    def get_tools_prompt_description(self) -> str:
        """Generate a concise textual overview of available tools for the AI system prompt."""
        lines = ["Available tools for creating learning data proposals:"]
        for tool in self.list_tools():
            dest_tag = " [DESTRUCTIVE]" if tool.is_destructive else ""
            params_str = ", ".join(
                f"{k}: {v.get('type', 'any')}{'*' if k in tool.required_parameters else ''}"
                for k, v in tool.parameters_schema.items()
            )
            lines.append(f"- {tool.name}({params_str}){dest_tag}: {tool.description}")
        return "\n".join(lines)

    def _register_default_tools(self) -> None:
        """Register the standard set of 17 application tools."""

        # ----------------- Journeys -----------------
        self.register(
            ToolDefinition(
                name="create_journey",
                description="Create a new learning journey, optionally with full metadata, phases, modules, objectives, projects, requirements, and notes.",
                parameters_schema={
                    "title": {"type": "string", "description": "Title of the learning roadmap"},
                    "description": {"type": "string", "description": "Detailed description of the roadmap"},
                    "goals": {"type": "array", "description": "Optional list of learning goals"},
                    "expected_outcomes": {"type": "array", "description": "Optional list of expected outcomes"},
                    "estimated_duration": {"type": "string", "description": "Optional total timeline (e.g. '8 weeks')"},
                    "weekly_study_schedule": {"type": "string", "description": "Optional study cadence (e.g. '10 hrs/week')"},
                    "target_skills": {"type": "array", "description": "Optional list of target skills or technologies"},
                    "sections": {
                        "type": "array",
                        "description": "Optional list of phases ({title, order?, duration?, why_it_matters?, learning_objectives?, recommended_priorities?, topics: [{title, item_type?, order?, description?, objectives?, project_details?, requirements?, note?}]})",
                    },
                },
                required_parameters=["title"],
                is_destructive=False,
                handler=_handle_create_journey,
            )
        )

        self.register(
            ToolDefinition(
                name="list_journeys",
                description="List all learning journeys for the current user.",
                parameters_schema={},
                required_parameters=[],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "journeys": [
                        {"id": j.id, "title": j.title, "description": j.description}
                        for j in s.journey_service.list_journeys(user_id=u)
                    ]
                },
            )
        )

        self.register(
            ToolDefinition(
                name="get_journey",
                description="Retrieve details of a specific journey.",
                parameters_schema={"journey_id": {"type": "integer", "description": "ID of the journey"}},
                required_parameters=["journey_id"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "journey": {
                        "id": (j := s.journey_service.get_journey(int(p["journey_id"]), user_id=u)).id,
                        "title": j.title,
                        "description": j.description,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="update_journey",
                description="Update the title or description of an existing journey.",
                parameters_schema={
                    "journey_id": {"type": "integer", "description": "ID of the journey to update"},
                    "title": {"type": "string", "description": "New title"},
                    "description": {"type": "string", "description": "New description"},
                },
                required_parameters=["journey_id", "title"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "journey": {
                        "id": (j := s.journey_service.update_journey(
                            journey_id=int(p["journey_id"]),
                            title=_fit_text(p["title"], Journey.MAX_TITLE_LENGTH),
                            description=_fit_text(
                                p.get("description", ""), Journey.MAX_DESCRIPTION_LENGTH
                            ),
                            user_id=u,
                        )).id,
                        "title": j.title,
                        "description": j.description,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="delete_journey",
                description="Delete a learning journey and all its sections, topics, and notes.",
                parameters_schema={"journey_id": {"type": "integer", "description": "ID of the journey to delete"}},
                required_parameters=["journey_id"],
                is_destructive=True,
                handler=_handle_delete_journey,
            )
        )

        # ----------------- Sections -----------------
        self.register(
            ToolDefinition(
                name="create_section",
                description="Create a new section inside a learning journey.",
                parameters_schema={
                    "journey_id": {"type": "integer", "description": "ID of the parent journey"},
                    "title": {"type": "string", "description": "Title of the section"},
                },
                required_parameters=["journey_id", "title"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "section": {
                        "id": (sec := s.section_service.create_section(
                            journey_id=int(p["journey_id"]),
                            title=_fit_text(p["title"], Section.MAX_TITLE_LENGTH),
                            user_id=u,
                        )).id,
                        "journey_id": sec.journey_id,
                        "title": sec.title,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="list_sections",
                description="List all sections in a journey.",
                parameters_schema={"journey_id": {"type": "integer", "description": "ID of the journey"}},
                required_parameters=["journey_id"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "sections": [
                        {"id": sec.id, "journey_id": sec.journey_id, "title": sec.title}
                        for sec in s.section_service.list_sections(int(p["journey_id"]), user_id=u)
                    ]
                },
            )
        )

        self.register(
            ToolDefinition(
                name="update_section",
                description="Rename an existing section.",
                parameters_schema={
                    "section_id": {"type": "integer", "description": "ID of the section to rename"},
                    "title": {"type": "string", "description": "New section title"},
                },
                required_parameters=["section_id", "title"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "section": {
                        "id": (sec := s.section_service.rename_section(
                            section_id=int(p["section_id"]),
                            title=_fit_text(p["title"], Section.MAX_TITLE_LENGTH),
                            user_id=u,
                        )).id,
                        "journey_id": sec.journey_id,
                        "title": sec.title,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="delete_section",
                description="Delete a section and its topics and notes.",
                parameters_schema={"section_id": {"type": "integer", "description": "ID of the section to delete"}},
                required_parameters=["section_id"],
                is_destructive=True,
                handler=_handle_delete_section,
            )
        )

        # ----------------- Topics -----------------
        self.register(
            ToolDefinition(
                name="create_topic",
                description="Add a new topic to a section.",
                parameters_schema={
                    "section_id": {"type": "integer", "description": "ID of the section"},
                    "title": {"type": "string", "description": "Title of the learning topic"},
                },
                required_parameters=["section_id", "title"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "topic": {
                        "id": (top := s.topic_service.create_topic(
                            section_id=int(p["section_id"]),
                            title=_fit_text(p["title"], Topic.MAX_TITLE_LENGTH),
                            user_id=u,
                        )).id,
                        "section_id": top.section_id,
                        "title": top.title,
                        "is_completed": top.is_completed,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="list_topics",
                description="List all topics belonging to a section.",
                parameters_schema={"section_id": {"type": "integer", "description": "ID of the section"}},
                required_parameters=["section_id"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "topics": [
                        {
                            "id": top.id,
                            "section_id": top.section_id,
                            "title": top.title,
                            "is_completed": top.is_completed,
                        }
                        for top in s.topic_service.list_topics(int(p["section_id"]), user_id=u)
                    ]
                },
            )
        )

        self.register(
            ToolDefinition(
                name="update_topic",
                description="Rename an existing learning topic.",
                parameters_schema={
                    "topic_id": {"type": "integer", "description": "ID of the topic"},
                    "title": {"type": "string", "description": "New topic title"},
                },
                required_parameters=["topic_id", "title"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "topic": {
                        "id": (top := s.topic_service.rename_topic(
                            topic_id=int(p["topic_id"]),
                            title=_fit_text(p["title"], Topic.MAX_TITLE_LENGTH),
                            user_id=u,
                        )).id,
                        "section_id": top.section_id,
                        "title": top.title,
                        "is_completed": top.is_completed,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="complete_topic",
                description="Mark a topic as completed.",
                parameters_schema={"topic_id": {"type": "integer", "description": "ID of the topic to mark complete"}},
                required_parameters=["topic_id"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "topic": {
                        "id": (top := s.topic_service.set_topic_completion(
                            topic_id=int(p["topic_id"]),
                            completed=True,
                            user_id=u,
                        )).id,
                        "title": top.title,
                        "is_completed": top.is_completed,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="pending_topic",
                description="Mark a completed topic back to pending.",
                parameters_schema={"topic_id": {"type": "integer", "description": "ID of the topic"}},
                required_parameters=["topic_id"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "topic": {
                        "id": (top := s.topic_service.set_topic_completion(
                            topic_id=int(p["topic_id"]),
                            completed=False,
                            user_id=u,
                        )).id,
                        "title": top.title,
                        "is_completed": top.is_completed,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="delete_topic",
                description="Delete a topic and its notes.",
                parameters_schema={"topic_id": {"type": "integer", "description": "ID of the topic to delete"}},
                required_parameters=["topic_id"],
                is_destructive=True,
                handler=_handle_delete_topic,
            )
        )

        # ----------------- Notes -----------------
        self.register(
            ToolDefinition(
                name="create_note",
                description="Attach a note or markdown summary to a topic.",
                parameters_schema={
                    "topic_id": {"type": "integer", "description": "ID of the topic"},
                    "content": {"type": "string", "description": "Content of the note"},
                },
                required_parameters=["topic_id", "content"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "note": {
                        "id": (n := s.note_service.create_note(
                            topic_id=int(p["topic_id"]),
                            content=p["content"],
                            user_id=u,
                        )).id,
                        "topic_id": n.topic_id,
                        "content": n.content,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="list_notes",
                description="List all notes attached to a topic.",
                parameters_schema={"topic_id": {"type": "integer", "description": "ID of the topic"}},
                required_parameters=["topic_id"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "notes": [
                        {"id": n.id, "topic_id": n.topic_id, "content": n.content}
                        for n in s.note_service.list_notes(int(p["topic_id"]), user_id=u)
                    ]
                },
            )
        )

        self.register(
            ToolDefinition(
                name="update_note",
                description="Update the content of an existing note.",
                parameters_schema={
                    "note_id": {"type": "integer", "description": "ID of the note to update"},
                    "content": {"type": "string", "description": "Updated note content"},
                },
                required_parameters=["note_id", "content"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "note": {
                        "id": (n := s.note_service.update_note(
                            note_id=int(p["note_id"]),
                            content=p["content"],
                            user_id=u,
                        )).id,
                        "topic_id": n.topic_id,
                        "content": n.content,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="delete_note",
                description="Delete a note by ID.",
                parameters_schema={"note_id": {"type": "integer", "description": "ID of the note to delete"}},
                required_parameters=["note_id"],
                is_destructive=True,
                handler=_handle_delete_note,
            )
        )

        # ----------------- Progress -----------------
        self.register(
            ToolDefinition(
                name="get_journey_progress",
                description="Retrieve calculated progress metrics for a journey.",
                parameters_schema={"journey_id": {"type": "integer", "description": "ID of the journey"}},
                required_parameters=["journey_id"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "progress": {
                        "completed_topics": (prog := s.progress_service.calculate_journey_progress(
                            journey_id=int(p["journey_id"]),
                            user_id=u,
                        )).completed_topics,
                        "total_topics": prog.total_topics,
                        "percentage": prog.percentage,
                    }
                },
            )
        )

        self.register(
            ToolDefinition(
                name="get_section_progress",
                description="Retrieve calculated progress metrics for a section.",
                parameters_schema={"section_id": {"type": "integer", "description": "ID of the section"}},
                required_parameters=["section_id"],
                is_destructive=False,
                handler=lambda s, u, p: {
                    "progress": {
                        "completed_topics": (prog := s.progress_service.calculate_section_progress(
                            section_id=int(p["section_id"]),
                            user_id=u,
                        )).completed_topics,
                        "total_topics": prog.total_topics,
                        "percentage": prog.percentage,
                    }
                },
            )
        )

        # ----------------- Learning Profile & Document Extraction -----------------
        self.register(
            ToolDefinition(
                name="get_profile",
                description="Retrieve the user's Learning Profile bio and all profile items with IDs.",
                parameters_schema={},
                required_parameters=[],
                is_destructive=False,
                handler=_handle_get_profile,
            )
        )

        self.register(
            ToolDefinition(
                name="add_profile_item",
                description="Add a skill, technology, language, experience, project, knowledge, or goal item to the user's Learning Profile.",
                parameters_schema={
                    "name": {"type": "string", "description": "Name of the skill, project, experience, education, or goal"},
                    "category": {
                        "type": "string",
                        "description": "One of: skill, technology, language, experience, project, education, knowledge, goal",
                    },
                    "level": {
                        "type": "string",
                        "description": "Optional proficiency level: beginner, intermediate, advanced, expert",
                    },
                    "description": {"type": "string", "description": "Optional summary or role/project details"},
                    "duration": {"type": "string", "description": "Optional duration (e.g. '6 months', '2023-2025')"},
                    "tools_used": {
                        "type": "array",
                        "description": "Optional list of tools/technologies used",
                    },
                    "organization": {"type": "string", "description": "Optional company, institution, issuer, or client"},
                    "role": {"type": "string", "description": "Optional job role, project role, or qualification"},
                    "start_date": {"type": "string", "description": "Optional start date"},
                    "end_date": {"type": "string", "description": "Optional end date or goal target timeframe"},
                    "is_current": {"type": "boolean", "description": "Whether currently active"},
                    "highlights": {"type": "array", "description": "Optional key responsibilities, achievements, or milestones"},
                    "status": {"type": "string", "description": "Optional status (active, in_progress, completed, paused)"},
                    "is_confirmed": {"type": "boolean", "description": "Whether item is confirmed (default true)"},
                    "source_type": {"type": "string", "description": "Optional source type (e.g. document, chat)"},
                    "source_id": {"type": "integer", "description": "Optional source document ID"},
                },
                required_parameters=["name", "category"],
                is_destructive=False,
                handler=_handle_add_profile_item,
            )
        )

        self.register(
            ToolDefinition(
                name="update_profile_item",
                description="Update an existing item in the user's Learning Profile by item_id.",
                parameters_schema={
                    "item_id": {"type": "integer", "description": "ID of the profile item to update"},
                    "name": {"type": "string", "description": "Updated item name"},
                    "category": {"type": "string", "description": "Updated category"},
                    "level": {"type": "string", "description": "Updated proficiency level"},
                    "description": {"type": "string", "description": "Updated description"},
                    "duration": {"type": "string", "description": "Updated duration"},
                    "tools_used": {"type": "array", "description": "Updated list of tools used"},
                    "organization": {"type": "string", "description": "Updated company/institution"},
                    "role": {"type": "string", "description": "Updated role or qualification"},
                    "start_date": {"type": "string", "description": "Updated start date"},
                    "end_date": {"type": "string", "description": "Updated end date or target timeframe"},
                    "is_current": {"type": "boolean", "description": "Updated active flag"},
                    "highlights": {"type": "array", "description": "Updated list of highlights"},
                    "status": {"type": "string", "description": "Updated status"},
                    "is_confirmed": {"type": "boolean", "description": "Updated confirmation flag"},
                },
                required_parameters=["item_id"],
                is_destructive=False,
                handler=_handle_update_profile_item,
            )
        )

        self.register(
            ToolDefinition(
                name="confirm_profile_item",
                description="Confirm an AI-inferred item on the user's Learning Profile.",
                parameters_schema={"item_id": {"type": "integer", "description": "ID of the profile item to confirm"}},
                required_parameters=["item_id"],
                is_destructive=False,
                handler=_handle_confirm_profile_item,
            )
        )

        self.register(
            ToolDefinition(
                name="delete_profile_item",
                description="Delete an item from the user's Learning Profile by item_id.",
                parameters_schema={"item_id": {"type": "integer", "description": "ID of the profile item to delete"}},
                required_parameters=["item_id"],
                is_destructive=True,
                handler=_handle_delete_profile_item,
            )
        )

        self.register(
            ToolDefinition(
                name="update_profile_bio",
                description="Update the user's Learning Profile background bio.",
                parameters_schema={"bio": {"type": "string", "description": "Updated profile bio text"}},
                required_parameters=["bio"],
                is_destructive=False,
                handler=_handle_update_profile_bio,
            )
        )

        self.register(
            ToolDefinition(
                name="generate_journey_from_document",
                description="Analyze an uploaded roadmap document with Masar's structured pipeline and create a complete journey preserving all phases, modules, objectives, projects, deliverables, and schedules.",
                parameters_schema={
                    "document_id": {"type": "integer", "description": "ID of the uploaded document to convert into a learning journey"},
                    "title": {"type": "string", "description": "Optional preview title for the journey"},
                    "extra_instructions": {"type": "string", "description": "Optional user tailoring guidance (timeline, preferences, or exclusions)"},
                },
                required_parameters=["document_id"],
                is_destructive=False,
                handler=_handle_generate_journey_from_document,
            )
        )

        self.register(
            ToolDefinition(
                name="extract_profile_from_document",
                description="Extract skills, technologies, languages, projects, and experience from an uploaded document into the user's profile.",
                parameters_schema={"document_id": {"type": "integer", "description": "ID of the uploaded document"}},
                required_parameters=["document_id"],
                is_destructive=False,
                handler=_handle_extract_profile_from_document,
            )
        )
