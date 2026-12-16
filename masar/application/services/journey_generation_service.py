"""Application service for structured AI learning journey generation from extracted documents."""

import json
import re
from dataclasses import dataclass, field
from typing import Any

from pydantic import ValidationError as PydanticValidationError

from masar.application.schemas.document_extraction import (
    ExtractedPhaseSchema,
    ExtractedRoadmapDocumentSchema,
)
from masar.application.schemas.journey_generation import (
    GeneratedJourneyDraftSchema,
    GeneratedLearningItemDraftSchema,
    GeneratedPhaseDraftSchema,
)
from masar.application.services._generation_helpers import (
    fit_generated_text,
    is_placeholder_title,
    parse_structured_json_object,
)
from masar.application.services.ai_service import AIService
from masar.application.services.document_structure_extractor import (
    parse_structured_roadmap,
)
from masar.domain.exceptions.journey import JourneyGenerationError
from masar.domain.models import (
    Journey,
    LearningObjective,
    ProjectDetails,
    ProjectRequirement,
    Section,
    Topic,
)
from masar.domain.models.ai import ChatMessage
from masar.domain.models.document import Document

_FILLER_STRINGS = {"none", "n/a", "na", "tbd", "todo", "not specified", "unknown", "-"}


@dataclass(frozen=True)
class GeneratedObjectiveSpec:
    """Persistence-ready objective specification belonging to a module or topic."""

    description: str
    order: int

    def to_domain(self, topic_id: int) -> LearningObjective:
        """Instantiate and validate a domain LearningObjective entity."""
        return LearningObjective(topic_id=topic_id, description=self.description, order=self.order)


@dataclass(frozen=True)
class GeneratedRequirementSpec:
    """Persistence-ready project requirement or deliverable specification."""

    description: str
    requirement_type: str
    order: int

    def to_domain(self, topic_id: int) -> ProjectRequirement:
        """Instantiate and validate a domain ProjectRequirement entity."""
        return ProjectRequirement(
            topic_id=topic_id,
            description=self.description,
            requirement_type=self.requirement_type,
            order=self.order,
        )


@dataclass(frozen=True)
class GeneratedItemPlan:
    """Validated learning module, topic, or project ready for persistence."""

    title: str
    item_type: str
    order: int
    description: str = ""
    objectives: list[GeneratedObjectiveSpec] = field(default_factory=list)
    project_details: ProjectDetails | None = None
    requirements: list[GeneratedRequirementSpec] = field(default_factory=list)

    def to_topic(self, section_id: int) -> Topic:
        """Instantiate and validate a domain Topic entity for a section."""
        return Topic(
            section_id=section_id,
            title=self.title,
            item_type=self.item_type,
            order=self.order,
            description=self.description,
            project_details=self.project_details,
        )

    def to_objectives(self, topic_id: int) -> list[LearningObjective]:
        """Instantiate all domain LearningObjective entities for this item."""
        return [spec.to_domain(topic_id) for spec in self.objectives]

    def to_requirements(self, topic_id: int) -> list[ProjectRequirement]:
        """Instantiate all domain ProjectRequirement entities for this project."""
        return [spec.to_domain(topic_id) for spec in self.requirements]


@dataclass(frozen=True)
class GeneratedPhasePlan:
    """Validated ordered learning phase containing modules and projects."""

    title: str
    order: int
    duration: str = ""
    why_it_matters: str = ""
    learning_objectives: list[str] = field(default_factory=list)
    recommended_priorities: list[str] = field(default_factory=list)
    items: list[GeneratedItemPlan] = field(default_factory=list)

    def to_section(self, journey_id: int) -> Section:
        """Instantiate and validate a domain Section entity for a journey."""
        return Section(
            journey_id=journey_id,
            title=self.title,
            order=self.order,
            duration=self.duration,
            why_it_matters=self.why_it_matters,
            learning_objectives=list(self.learning_objectives),
            recommended_priorities=list(self.recommended_priorities),
        )


@dataclass(frozen=True)
class GeneratedJourneyPlan:
    """Complete structured learning journey bundle validated against Masar domain rules."""

    journey: Journey
    phases: list[GeneratedPhasePlan]
    source_warnings: list[str] = field(default_factory=list)


def _clean_optional_str(raw: Any, max_len: int) -> str:
    if raw is None or not isinstance(raw, str):
        return ""
    stripped = raw.strip()
    if not stripped or stripped.lower() in _FILLER_STRINGS:
        return ""
    return str(fit_generated_text(stripped, max_len))


def _clean_str_list(raw: Any, max_item_len: int = 300) -> list[str]:
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for item in raw:
        if not isinstance(item, str):
            continue
        cleaned = _clean_optional_str(item, max_item_len)
        if cleaned and cleaned.lower() not in seen:
            seen.add(cleaned.lower())
            out.append(cleaned)
    return out


class JourneyGenerationService:
    """Converts extracted document structures into validated Masar learning journeys via AI."""

    MAX_SOURCE_CHARS = 8000
    _ENRICHMENT_ITEM_THRESHOLD = 8
    _COMPACT_RAW_CHARS = 1200

    def __init__(self, ai_service: AIService) -> None:
        self._ai_service = ai_service

    @staticmethod
    def _sanitize_item_title(raw_title: str) -> str:
        """Strip checklist markers, bullets, and newlines from an extracted item title cleanly."""
        cleaned = re.sub(r"^\s*(?:[-*•]\s*)?\[[xX ]?\]\s*", "", raw_title or "")
        cleaned = cleaned.replace("[ ]", "").replace("[x]", "").replace("[X]", "").replace("•", " ")
        cleaned = " ".join(cleaned.splitlines()).strip()
        cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()
        return _clean_optional_str(cleaned, Topic.MAX_TITLE_LENGTH)

    @classmethod
    def _extracted_phase_items(cls, ext_phase: ExtractedPhaseSchema) -> list[dict[str, Any]]:
        """Convert all extracted topics and projects of a phase into normalized item dicts."""
        items: list[dict[str, Any]] = []
        raw_entries: list[tuple[int, int, str, Any]] = []
        for idx, topic in enumerate(ext_phase.topics, start=1):
            raw_entries.append((topic.order or idx, 0, f"t_{idx}", topic))
        base_proj_order = len(ext_phase.topics) + 1
        for idx, proj in enumerate(ext_phase.projects, start=0):
            raw_entries.append((proj.order or (base_proj_order + idx), 1, f"p_{idx}", proj))
        raw_entries.sort(key=lambda tup: (tup[0], tup[1], tup[2]))

        for item_order, (_, _, kind_tag, entry) in enumerate(raw_entries, start=1):
            if kind_tag.startswith("t_"):
                title = cls._sanitize_item_title(entry.title)
                if not title or len(title) < 2 or is_placeholder_title(title):
                    continue
                item_type = entry.item_type if entry.item_type in ("topic", "module") else "module"
                desc = _clean_optional_str(entry.description, Topic.MAX_DESCRIPTION_LENGTH)
                obj_texts: list[str] = []
                seen_obj: set[str] = set()
                for raw_text in [*entry.learning_objectives, *(c.text for c in entry.checklist), *entry.subtopics]:
                    cleaned = _clean_optional_str(raw_text, 1000)
                    if cleaned and len(cleaned) >= 2 and cleaned.lower() not in seen_obj:
                        seen_obj.add(cleaned.lower())
                        obj_texts.append(cleaned)
                items.append(
                    {
                        "title": title,
                        "item_type": item_type,
                        "order": item_order,
                        "description": desc,
                        "objectives": [
                            {"description": text, "order": o_idx}
                            for o_idx, text in enumerate(obj_texts, start=1)
                        ],
                        "project_details": None,
                        "requirements": [],
                    }
                )
            else:
                title = cls._sanitize_item_title(entry.title)
                if not title or len(title) < 2 or is_placeholder_title(title):
                    continue
                desc = _clean_optional_str(entry.description, Topic.MAX_DESCRIPTION_LENGTH)
                pd_desc = _clean_optional_str(entry.description, 2000)
                pd_deliverables = _clean_str_list(entry.deliverables)
                pd_techs = _clean_str_list(entry.technologies, max_item_len=120)
                req_entries: list[dict[str, Any]] = []
                seen_req: set[str] = set()
                req_idx = 1
                for req_text in [*entry.requirements, *(c.text for c in entry.checklist)]:
                    cleaned = _clean_optional_str(req_text, 1000)
                    if cleaned and len(cleaned) >= 2 and cleaned.lower() not in seen_req:
                        seen_req.add(cleaned.lower())
                        req_entries.append(
                            {"description": cleaned, "requirement_type": "requirement", "order": req_idx}
                        )
                        req_idx += 1
                for deliv_text in pd_deliverables:
                    cleaned = _clean_optional_str(deliv_text, 1000)
                    if cleaned and len(cleaned) >= 2 and cleaned.lower() not in seen_req:
                        seen_req.add(cleaned.lower())
                        req_entries.append(
                            {"description": cleaned, "requirement_type": "deliverable", "order": req_idx}
                        )
                        req_idx += 1
                items.append(
                    {
                        "title": title,
                        "item_type": "project",
                        "order": item_order,
                        "description": desc,
                        "objectives": [],
                        "project_details": {
                            "description": pd_desc,
                            "objectives": _clean_str_list(entry.requirements)[:6],
                            "deliverables": pd_deliverables,
                            "technologies": pd_techs,
                        },
                        "requirements": req_entries,
                    }
                )
        return items

    def generate_from_document(
        self,
        source: Document | ExtractedRoadmapDocumentSchema | str,
        *,
        filename: str = "",
        user_id: int | None = None,
        extra_instructions: str = "",
    ) -> GeneratedJourneyPlan:
        """Convert a document or structured extraction into a domain-validated GeneratedJourneyPlan."""
        if isinstance(source, Document):
            raw_text = source.extracted_text
            resolved_name = source.filename
            extracted = parse_structured_roadmap(raw_text, filename=resolved_name)
        elif isinstance(source, ExtractedRoadmapDocumentSchema):
            extracted = source
            raw_text = source.model_dump_json(indent=2)
            resolved_name = filename or source.title
        elif isinstance(source, str):
            if not source.strip():
                raise JourneyGenerationError("Cannot generate a journey from empty document text.")
            raw_text = source
            resolved_name = filename
            extracted = parse_structured_roadmap(raw_text, filename=resolved_name)
        else:
            raise JourneyGenerationError("Unsupported source input for journey generation.")

        total_extracted_items = sum(len(p.topics) + len(p.projects) for p in extracted.phases)
        use_enrichment_mode = (
            len(extracted.phases) >= 1 and total_extracted_items >= self._ENRICHMENT_ITEM_THRESHOLD
        )

        grounding_corpus = f"{raw_text}\n{extracted.model_dump_json()}".lower()
        if use_enrichment_mode:
            messages = self._build_enrichment_prompt_messages(
                extracted=extracted,
                raw_text=raw_text,
                filename=resolved_name,
                extra_instructions=extra_instructions,
            )
            ai_response = self._ai_service.chat(messages, temperature=0.15, max_tokens=2600)
        else:
            messages = self._build_prompt_messages(
                extracted=extracted,
                raw_text=raw_text,
                filename=resolved_name,
                extra_instructions=extra_instructions,
            )
            ai_response = self._ai_service.chat(messages, temperature=0.15, max_tokens=3000)

        raw_payload = parse_structured_json_object(
            ai_response.content,
            empty_error="AI returned an empty response while generating structured journey.",
            error_cls=JourneyGenerationError,
        )
        normalized_payload = self._normalize_ai_payload(
            raw_payload,
            grounding_corpus=grounding_corpus,
            extracted=extracted,
        )

        try:
            draft = GeneratedJourneyDraftSchema.model_validate(normalized_payload)
        except PydanticValidationError as exc:
            raise JourneyGenerationError(
                f"AI generated an invalid learning journey structure: {exc}"
            ) from exc

        return self._build_validated_plan(
            draft,
            user_id=user_id,
            warnings=list(extracted.warnings),
        )

    def _build_enrichment_prompt_messages(
        self,
        *,
        extracted: ExtractedRoadmapDocumentSchema,
        raw_text: str,
        filename: str,
        extra_instructions: str,
    ) -> list[ChatMessage]:
        """Build a compact metadata-only enrichment prompt for rich pre-extracted roadmaps."""
        compact_overview = {
            "title": extracted.title,
            "description": extracted.description,
            "goals": extracted.goals[:8],
            "expected_outcomes": extracted.expected_outcomes[:6],
            "estimated_duration": extracted.estimated_duration,
            "weekly_study_schedule": extracted.weekly_study_schedule,
            "technologies": extracted.technologies[:20],
            "milestones": extracted.milestones[:8],
            "phases": [
                {
                    "order": p.order or idx,
                    "title": p.title,
                    "duration": p.duration,
                    "explanation": p.explanation,
                    "learning_objectives": p.learning_objectives[:5],
                    "priorities": p.priorities[:5],
                    "topic_titles": [t.title for t in p.topics[:6]],
                    "project_titles": [pr.title for pr in p.projects[:3]],
                    "total_items": len(p.topics) + len(p.projects),
                }
                for idx, p in enumerate(extracted.phases, start=1)
            ],
        }
        compact_json = json.dumps(compact_overview, separators=(",", ":"), ensure_ascii=False)
        intro_excerpt = raw_text[: self._COMPACT_RAW_CHARS].strip()

        system_prompt = (
            "You are Masar's Curriculum Architect. Enrich the extracted roadmap outline into compact single-line JSON metadata.\n\n"
            "STRICT RULES:\n"
            "1. Output ONLY ONE valid minified JSON object on a single line (no indentation/pretty-printing, no markdown fences).\n"
            "2. Keep text crisp and bounded: description <=280 chars, goals <=4 short items, expected_outcomes <=3 short items, "
            "each phase why_it_matters <=180 chars, <=2 learning_objectives, <=2 recommended_priorities.\n"
            "3. Do NOT repeat individual topics/projects arrays — Masar preserves all extracted modules, projects, objectives, and deliverables automatically.\n"
            f"4. Return the EXACT same {len(extracted.phases)} phases with their exact `order` numbers and titles from ROADMAP OUTLINE JSON; do NOT split, merge, or add extra phases.\n\n"
            'JSON KEYS: {"title":str,"description":str,"goals":[str],"expected_outcomes":[str],"estimated_duration":str,"weekly_study_schedule":str,"target_skills":[str],"phases":[{"order":int,"title":str,"duration":str,"why_it_matters":str,"learning_objectives":[str],"recommended_priorities":[str]}]}'
        )

        extra_block = (
            f"\nADDITIONAL USER GUIDANCE:\n{extra_instructions.strip()}\n"
            if extra_instructions and extra_instructions.strip()
            else ""
        )
        source_label = filename or extracted.title
        user_prompt = (
            f"DOCUMENT SOURCE: {source_label}\n"
            f"{extra_block}"
            f"ROADMAP OUTLINE JSON:\n{compact_json}\n\n"
            f"INTRO EXCERPT:\n{intro_excerpt}\n"
        )
        return [
            ChatMessage(role="system", content=system_prompt),
            ChatMessage(role="user", content=user_prompt),
        ]

    def _build_prompt_messages(
        self,
        *,
        extracted: ExtractedRoadmapDocumentSchema,
        raw_text: str,
        filename: str,
        extra_instructions: str,
    ) -> list[ChatMessage]:
        structured_json = json.dumps(
            extracted.model_dump(exclude_defaults=True),
            separators=(",", ":"),
            ensure_ascii=False,
        )
        has_extracted_phases = len(extracted.phases) >= 1 and any(
            p.topics or p.projects for p in extracted.phases
        )
        raw_limit = self._COMPACT_RAW_CHARS if has_extracted_phases else self.MAX_SOURCE_CHARS
        trimmed_raw = raw_text[:raw_limit]
        if len(raw_text) > raw_limit:
            trimmed_raw += "\n\n[Source text trimmed cleanly...]"

        system_prompt = (
            "You are Masar's Curriculum Architect. Convert the provided extracted learning roadmap "
            "into strictly grounded, structured JSON matching Masar's enriched learning journey schema.\n\n"
            "STRICT RULES:\n"
            "1. Respond ONLY with a single valid JSON object (no markdown commentary outside JSON).\n"
            "2. Preserve the source roadmap's exact learning order, phase durations, weekly study schedule, and hierarchy.\n"
            "3. Distinguish conceptual modules ('item_type': 'module') from hands-on projects ('item_type': 'project').\n"
            "4. Keep each individual checklist/objective separate in `objectives` (for modules) or `requirements` "
            "(`requirement_type`: 'requirement' or 'deliverable', for projects). NEVER compress a checklist into a topic title.\n"
            "5. ONLY use facts, technologies, projects, goals, outcomes, and objectives explicitly supported by the source. "
            "If the source omits a field (e.g., weekly_study_schedule or estimated_duration), leave it as '' or []. DO NOT invent content.\n"
            "6. Non-project items MUST NOT include `project_details` or `requirements`.\n\n"
            "REQUIRED JSON SHAPE:\n"
            "{\n"
            '  "title": "string (<=100 chars)",\n'
            '  "description": "string (<=1000 chars)",\n'
            '  "goals": ["string"],\n'
            '  "expected_outcomes": ["string"],\n'
            '  "estimated_duration": "string or empty",\n'
            '  "weekly_study_schedule": "string or empty",\n'
            '  "target_skills": ["string"],\n'
            '  "phases": [\n'
            "    {\n"
            '      "title": "string (<=100 chars)",\n'
            '      "order": 1,\n'
            '      "duration": "string or empty",\n'
            '      "why_it_matters": "string or empty",\n'
            '      "learning_objectives": ["string"],\n'
            '      "recommended_priorities": ["string"],\n'
            '      "items": [\n'
            "        {\n"
            '          "title": "string (<=100 chars)",\n'
            '          "item_type": "module | project | topic",\n'
            '          "order": 1,\n'
            '          "description": "string",\n'
            '          "objectives": [{"description": "string", "order": 1}],\n'
            '          "project_details": {"description": "string", "objectives": ["string"], "deliverables": ["string"], "technologies": ["string"]} | null,\n'
            '          "requirements": [{"description": "string", "requirement_type": "requirement | deliverable", "order": 1}]\n'
            "        }\n"
            "      ]\n"
            "    }\n"
            "  ]\n"
            "}"
        )

        extra_block = (
            f"\nADDITIONAL USER GUIDANCE:\n{extra_instructions.strip()}\n"
            if extra_instructions and extra_instructions.strip()
            else ""
        )
        source_label = filename or extracted.title
        user_prompt = (
            f"DOCUMENT SOURCE: {source_label}\n"
            f"{extra_block}\n"
            f"STRUCTURED EXTRACTION SUMMARY:\n{structured_json}\n\n"
            f"NORMALIZED SOURCE EXCERPT:\n{trimmed_raw}\n"
        )
        return [
            ChatMessage(role="system", content=system_prompt),
            ChatMessage(role="user", content=user_prompt),
        ]

    def _normalize_ai_payload(
        self,
        raw: dict[str, Any],
        *,
        grounding_corpus: str,
        extracted: ExtractedRoadmapDocumentSchema | None = None,
    ) -> dict[str, Any]:
        """Sanitize lengths, strip filler, preserve order, merge extracted items, and drop fabricated tools."""
        if not isinstance(raw.get("phases"), list) or not raw.get("phases"):
            raise JourneyGenerationError(
                "AI output did not include any structured learning phases."
            )

        raw_skills = _clean_str_list(raw.get("target_skills"), max_item_len=120)
        if not raw_skills and extracted is not None:
            raw_skills = _clean_str_list(extracted.technologies, max_item_len=120)
        grounded_skills = [
            skill for skill in raw_skills if skill.lower() in grounding_corpus
        ]

        ext_by_order: dict[int, tuple[int, ExtractedPhaseSchema]] = {}
        if extracted is not None:
            for e_idx, ext_p in enumerate(extracted.phases, start=1):
                ext_by_order[ext_p.order or e_idx] = (e_idx, ext_p)

        normalized_phases: list[dict[str, Any]] = []
        used_ext_indices: set[int] = set()
        for p_idx, phase_raw in enumerate(raw["phases"], start=1):
            if not isinstance(phase_raw, dict):
                raise JourneyGenerationError("Each phase in AI output must be a JSON object.")
            raw_items = phase_raw.get("items")
            if raw_items is None:
                raw_items = []
            if not isinstance(raw_items, list):
                raise JourneyGenerationError("Phase items must be a list.")

            p_order_val = phase_raw.get("order")
            raw_p_title = str(phase_raw.get("title") or "").strip().lower()
            matched_ext: ExtractedPhaseSchema | None = None
            matched_ext_idx: int | None = None
            if extracted is not None:
                if raw_p_title:
                    for e_idx, ext_p in enumerate(extracted.phases, start=1):
                        if e_idx in used_ext_indices:
                            continue
                        ext_t = ext_p.title.strip().lower()
                        if ext_t == raw_p_title or (len(ext_t) >= 4 and (ext_t in raw_p_title or raw_p_title in ext_t)):
                            matched_ext = ext_p
                            matched_ext_idx = e_idx
                            break
                if (
                    matched_ext is None
                    and isinstance(p_order_val, int)
                    and not isinstance(p_order_val, bool)
                    and p_order_val in ext_by_order
                ):
                    e_idx, ext_p = ext_by_order[p_order_val]
                    if e_idx not in used_ext_indices:
                        matched_ext = ext_p
                        matched_ext_idx = e_idx
                if matched_ext is None and len(raw["phases"]) == len(extracted.phases):
                    if p_idx not in used_ext_indices and p_idx - 1 < len(extracted.phases):
                        matched_ext = extracted.phases[p_idx - 1]
                        matched_ext_idx = p_idx

            if matched_ext_idx is not None:
                used_ext_indices.add(matched_ext_idx)

            used_enrichment = not raw_items and matched_ext is not None
            if used_enrichment and matched_ext is not None:
                normalized_items = self._extracted_phase_items(matched_ext)
            else:
                normalized_items = []
            for i_idx, item_raw in enumerate(raw_items, start=1):
                if not isinstance(item_raw, dict):
                    raise JourneyGenerationError("Each learning item must be a JSON object.")
                item_title = _clean_optional_str(item_raw.get("title"), Topic.MAX_TITLE_LENGTH)
                if not item_title or is_placeholder_title(item_title):
                    raise JourneyGenerationError(
                        f"AI generated an empty or placeholder learning item title: {item_raw.get('title')!r}"
                    )

                raw_type = item_raw.get("item_type", "module")
                if not isinstance(raw_type, str) or raw_type.strip().lower() not in (
                    "topic",
                    "module",
                    "project",
                ):
                    raise JourneyGenerationError(
                        f"Invalid AI item_type {raw_type!r}; expected 'topic', 'module', or 'project'."
                    )
                item_type = raw_type.strip().lower()

                item_order = item_raw.get("order")
                resolved_order = (
                    int(item_order)
                    if isinstance(item_order, int) and not isinstance(item_order, bool) and item_order >= 0
                    else i_idx
                )

                # Parse objectives (support string list or structured dict list)
                raw_objs = item_raw.get("objectives") or []
                if not isinstance(raw_objs, list):
                    raise JourneyGenerationError("Item objectives must be a list.")
                normalized_objs: list[dict[str, Any]] = []
                for o_idx, obj in enumerate(raw_objs, start=1):
                    if isinstance(obj, str):
                        desc = _clean_optional_str(obj, 1000)
                        if desc:
                            normalized_objs.append({"description": desc, "order": o_idx})
                    elif isinstance(obj, dict):
                        desc = _clean_optional_str(obj.get("description"), 1000)
                        if not desc:
                            raise JourneyGenerationError("Objective description cannot be empty.")
                        ord_val = obj.get("order")
                        normalized_objs.append(
                            {
                                "description": desc,
                                "order": ord_val
                                if isinstance(ord_val, int) and not isinstance(ord_val, bool) and ord_val >= 0
                                else o_idx,
                            }
                        )
                    else:
                        raise JourneyGenerationError("Invalid objective entry format in AI response.")

                # Project-specific details & requirements: do NOT silently swallow invalid attachment on non-project!
                raw_pd = item_raw.get("project_details")
                raw_reqs = item_raw.get("requirements")

                normalized_pd: dict[str, Any] | None = None
                if isinstance(raw_pd, dict):
                    pd_techs = _clean_str_list(raw_pd.get("technologies"), max_item_len=120)
                    grounded_pd_techs = [
                        t for t in pd_techs if t.lower() in grounding_corpus
                    ]
                    normalized_pd = {
                        "description": _clean_optional_str(raw_pd.get("description"), 2000),
                        "objectives": _clean_str_list(raw_pd.get("objectives")),
                        "deliverables": _clean_str_list(raw_pd.get("deliverables")),
                        "technologies": grounded_pd_techs,
                    }
                elif raw_pd is not None:
                    raise JourneyGenerationError("project_details must be an object or null.")

                normalized_reqs: list[dict[str, Any]] = []
                if raw_reqs is not None:
                    if not isinstance(raw_reqs, list):
                        raise JourneyGenerationError("requirements must be a list.")
                    for r_idx, req in enumerate(raw_reqs, start=1):
                        if isinstance(req, str):
                            r_desc = _clean_optional_str(req, 1000)
                            if r_desc:
                                normalized_reqs.append(
                                    {
                                        "description": r_desc,
                                        "requirement_type": "requirement",
                                        "order": r_idx,
                                    }
                                )
                        elif isinstance(req, dict):
                            r_desc = _clean_optional_str(req.get("description"), 1000)
                            if not r_desc:
                                raise JourneyGenerationError("Requirement description cannot be empty.")
                            r_type = str(req.get("requirement_type", "requirement")).strip().lower()
                            r_ord = req.get("order")
                            normalized_reqs.append(
                                {
                                    "description": r_desc,
                                    "requirement_type": r_type,
                                    "order": r_ord
                                    if isinstance(r_ord, int) and not isinstance(r_ord, bool) and r_ord >= 0
                                    else r_idx,
                                }
                            )
                        else:
                            raise JourneyGenerationError("Invalid requirement entry format.")

                normalized_items.append(
                    {
                        "title": item_title,
                        "item_type": item_type,
                        "order": resolved_order,
                        "description": _clean_optional_str(
                            item_raw.get("description"), Topic.MAX_DESCRIPTION_LENGTH
                        ),
                        "objectives": normalized_objs,
                        "project_details": normalized_pd,
                        "requirements": normalized_reqs,
                    }
                )

            normalized_items.sort(key=lambda entry: entry["order"])

            phase_title = _clean_optional_str(phase_raw.get("title"), Section.MAX_TITLE_LENGTH)
            if not phase_title or is_placeholder_title(phase_title):
                raise JourneyGenerationError(
                    f"AI generated an empty or placeholder phase title: {phase_raw.get('title')!r}"
                )
            p_order = phase_raw.get("order")
            resolved_p_order = (
                int(p_order)
                if isinstance(p_order, int) and not isinstance(p_order, bool) and p_order >= 0
                else p_idx
            )

            p_duration = _clean_optional_str(
                phase_raw.get("duration"), Section.MAX_DURATION_LENGTH
            )
            p_why = _clean_optional_str(
                phase_raw.get("why_it_matters"), Section.MAX_WHY_LENGTH
            )
            p_objs = _clean_str_list(phase_raw.get("learning_objectives"))
            p_priorities = _clean_str_list(phase_raw.get("recommended_priorities"))
            if matched_ext is not None:
                if not p_duration:
                    p_duration = _clean_optional_str(
                        matched_ext.duration, Section.MAX_DURATION_LENGTH
                    )
                if not p_why:
                    p_why = _clean_optional_str(
                        matched_ext.explanation, Section.MAX_WHY_LENGTH
                    )
                if not p_objs:
                    p_objs = _clean_str_list(matched_ext.learning_objectives)
                if not p_priorities:
                    p_priorities = _clean_str_list(matched_ext.priorities)

            normalized_phases.append(
                {
                    "title": phase_title,
                    "order": resolved_p_order,
                    "duration": p_duration,
                    "why_it_matters": p_why,
                    "learning_objectives": p_objs,
                    "recommended_priorities": p_priorities,
                    "items": normalized_items,
                }
            )

        if extracted is not None and len(normalized_phases) < len(extracted.phases):
            any_enrichment = all(not p_raw.get("items") for p_raw in raw["phases"] if isinstance(p_raw, dict))
            if any_enrichment:
                for e_idx, ext_p in enumerate(extracted.phases, start=1):
                    if e_idx in used_ext_indices:
                        continue
                    ext_key = ext_p.order or e_idx
                    ext_title = _clean_optional_str(ext_p.title, Section.MAX_TITLE_LENGTH)
                    if not ext_title or is_placeholder_title(ext_title):
                        continue
                    normalized_phases.append(
                        {
                            "title": ext_title,
                            "order": ext_key,
                            "duration": _clean_optional_str(ext_p.duration, Section.MAX_DURATION_LENGTH),
                            "why_it_matters": _clean_optional_str(ext_p.explanation, Section.MAX_WHY_LENGTH),
                            "learning_objectives": _clean_str_list(ext_p.learning_objectives),
                            "recommended_priorities": _clean_str_list(ext_p.priorities),
                            "items": self._extracted_phase_items(ext_p),
                        }
                    )

        normalized_phases.sort(key=lambda entry: entry["order"])

        j_title = _clean_optional_str(raw.get("title"), Journey.MAX_TITLE_LENGTH)
        if not j_title or is_placeholder_title(j_title):
            raise JourneyGenerationError(
                f"AI generated an empty or placeholder journey title: {raw.get('title')!r}"
            )

        j_desc = _clean_optional_str(raw.get("description"), Journey.MAX_DESCRIPTION_LENGTH)
        j_goals = _clean_str_list(raw.get("goals"))
        j_outcomes = _clean_str_list(raw.get("expected_outcomes"))
        j_duration = _clean_optional_str(
            raw.get("estimated_duration"), Journey.MAX_DURATION_LENGTH
        )
        j_schedule = _clean_optional_str(
            raw.get("weekly_study_schedule"), Journey.MAX_SCHEDULE_LENGTH
        )
        if extracted is not None:
            if not j_desc:
                j_desc = _clean_optional_str(extracted.description, Journey.MAX_DESCRIPTION_LENGTH)
            if not j_goals:
                j_goals = _clean_str_list(extracted.goals)
            if not j_outcomes:
                j_outcomes = _clean_str_list(extracted.expected_outcomes)
            if not j_duration:
                j_duration = _clean_optional_str(
                    extracted.estimated_duration, Journey.MAX_DURATION_LENGTH
                )
            if not j_schedule:
                j_schedule = _clean_optional_str(
                    extracted.weekly_study_schedule, Journey.MAX_SCHEDULE_LENGTH
                )

        return {
            "title": j_title,
            "description": j_desc,
            "goals": j_goals,
            "expected_outcomes": j_outcomes,
            "estimated_duration": j_duration,
            "weekly_study_schedule": j_schedule,
            "target_skills": grounded_skills,
            "phases": normalized_phases,
        }

    def _build_validated_plan(
        self,
        draft: GeneratedJourneyDraftSchema,
        *,
        user_id: int | None,
        warnings: list[str],
    ) -> GeneratedJourneyPlan:
        journey = Journey(
            user_id=user_id,
            title=draft.title,
            description=draft.description,
            goals=list(draft.goals),
            expected_outcomes=list(draft.expected_outcomes),
            estimated_duration=draft.estimated_duration,
            weekly_study_schedule=draft.weekly_study_schedule,
            target_skills=list(draft.target_skills),
        )

        phase_plans: list[GeneratedPhasePlan] = []
        for phase in draft.phases:
            # Validate Section domain invariants upfront using placeholder positive journey_id
            Section(
                journey_id=1,
                title=phase.title,
                order=phase.order,
                duration=phase.duration,
                why_it_matters=phase.why_it_matters,
                learning_objectives=list(phase.learning_objectives),
                recommended_priorities=list(phase.recommended_priorities),
            )
            item_plans: list[GeneratedItemPlan] = []
            for item in phase.items:
                pd_domain: ProjectDetails | None = None
                if item.project_details is not None:
                    pd_domain = ProjectDetails(
                        description=item.project_details.description,
                        objectives=list(item.project_details.objectives),
                        deliverables=list(item.project_details.deliverables),
                        technologies=list(item.project_details.technologies),
                    )
                Topic(
                    section_id=1,
                    title=item.title,
                    item_type=item.item_type,
                    order=item.order,
                    description=item.description,
                    project_details=pd_domain,
                )
                obj_specs = [
                    GeneratedObjectiveSpec(description=o.description, order=o.order)
                    for o in item.objectives
                ]
                req_specs = [
                    GeneratedRequirementSpec(
                        description=r.description,
                        requirement_type=r.requirement_type,
                        order=r.order,
                    )
                    for r in item.requirements
                ]
                for o_spec in obj_specs:
                    o_spec.to_domain(1)
                for r_spec in req_specs:
                    r_spec.to_domain(1)

                item_plans.append(
                    GeneratedItemPlan(
                        title=item.title,
                        item_type=item.item_type,
                        order=item.order,
                        description=item.description,
                        objectives=obj_specs,
                        project_details=pd_domain,
                        requirements=req_specs,
                    )
                )

            phase_plans.append(
                GeneratedPhasePlan(
                    title=phase.title,
                    order=phase.order,
                    duration=phase.duration,
                    why_it_matters=phase.why_it_matters,
                    learning_objectives=list(phase.learning_objectives),
                    recommended_priorities=list(phase.recommended_priorities),
                    items=item_plans,
                )
            )

        return GeneratedJourneyPlan(
            journey=journey,
            phases=phase_plans,
            source_warnings=warnings,
        )
