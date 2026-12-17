"""Document-first analysis helpers for conversational learning journey generation."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Iterable

from masar.application.schemas.document_extraction import ExtractedRoadmapDocumentSchema
from masar.application.services.document_structure_extractor import parse_structured_roadmap
from masar.domain.models.document import Document
from masar.domain.models.profile import LearningProfile

READINESS_READY = "ready_to_generate"
READINESS_AMBIGUOUS = "ambiguous_needs_clarification"
READINESS_MISSING = "missing_essential_info"

_TIMELINE_PATTERN = re.compile(
    r"\b\d+(?:\s*[-–to]+\s*\d+)?\s*(?:weeks?|months?|days?)\b", re.IGNORECASE
)
_HOURS_PATTERN = re.compile(
    r"\b\d+(?:\.\d+)?(?:\s*[-–to]+\s*\d+(?:\.\d+)?)?\s*(?:hours?|hrs?)\s*(?:/|per\s*)?(?:day|week|daily|weekly)?\b",
    re.IGNORECASE,
)
_AMBIGUOUS_OPTION_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(
            r"\b(?:option\s*(?:a|1)|track\s*(?:a|1)|path\s*(?:a|1))\b[\s\S]{0,400}\b(?:option\s*(?:b|2)|track\s*(?:b|2)|path\s*(?:b|2))\b",
            re.IGNORECASE,
        ),
        "Multiple competing tracks or options (e.g., Option/Track A vs B) are present without specifying which path to build.",
    ),
    (
        re.compile(
            r"\b(?:choose\s+(?:between|one\s+of)|select\s+either|either\s+[^.!?\n]{3,80}\s+or\s+[^.!?\n]{3,80})\b",
            re.IGNORECASE,
        ),
        "The document contains an explicit either/or choice that requires the user's selection.",
    ),
    (
        re.compile(
            r"\bbeginner\s*(?:/|or|vs\.?)\s*advanced\b",
            re.IGNORECASE,
        ),
        "Multiple target proficiency levels (e.g., Beginner vs Advanced) are presented without choosing one.",
    ),
)
_RESUME_HINTS_PATTERN = re.compile(
    r"\b(?:curriculum vitae|work experience|education|employment history|skills summary|references)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class DocumentPlanningAnalysis:
    """Deterministic readiness assessment of an uploaded document for roadmap generation."""

    filename: str
    document_id: int | None
    extracted: ExtractedRoadmapDocumentSchema
    status: str
    already_covered: tuple[str, ...]
    missing_or_ambiguous: tuple[str, ...]
    ambiguities: tuple[str, ...]


def _collect_ambiguities(
    extracted: ExtractedRoadmapDocumentSchema,
    raw_text: str,
) -> list[str]:
    ambiguities: list[str] = []
    for pattern, reason in _AMBIGUOUS_OPTION_PATTERNS:
        if pattern.search(raw_text):
            ambiguities.append(reason)

    durations_found = {m.group(0).strip().lower() for m in _TIMELINE_PATTERN.finditer(raw_text)}
    if (
        len(durations_found) >= 2
        and not extracted.estimated_duration
        and not any(p.duration for p in extracted.phases)
        and re.search(r"\b(?:or|vs\.?|choose|option|track)\b", raw_text, re.IGNORECASE)
    ):
        ambiguities.append(
            "Multiple conflicting timeline durations appear without a clear primary schedule."
        )

    total_items = sum(len(p.topics) + len(p.projects) for p in extracted.phases)
    ambiguous_warnings = [
        w
        for w in extracted.warnings
        if re.search(r"\b(?:ambiguous|conflict|multiple|scanned|unreadable|garbled|unclear)\b", w, re.IGNORECASE)
    ]
    if ambiguous_warnings and (not extracted.phases or total_items < 2):
        ambiguities.append(
            "Document structure is ambiguous or unreadable: " + "; ".join(ambiguous_warnings[:2])
        )

    # Deduplicate preserving order
    seen: set[str] = set()
    unique: list[str] = []
    for item in ambiguities:
        key = item.lower()
        if key not in seen:
            seen.add(key)
            unique.append(item)
    return unique


def _user_text_context(
    user_message: str,
    prior_user_messages: Iterable[str],
) -> tuple[bool, bool, bool]:
    combined = "\n".join([user_message, *prior_user_messages]).strip()
    has_timeline = bool(_TIMELINE_PATTERN.search(combined))
    has_hours = bool(_HOURS_PATTERN.search(combined))
    has_explicit_focus = bool(
        re.search(
            r"\b(?:focus\s+on|goal\s+is|prepare\s+for|target\s+role|academic|career|project[- ]?first|beginner|intermediate|advanced)\b",
            combined,
            re.IGNORECASE,
        )
    )
    return has_timeline, has_hours, has_explicit_focus


def analyze_document_for_planning(
    document: Document,
    *,
    profile: LearningProfile | None = None,
    user_message: str = "",
    prior_user_messages: Iterable[str] = (),
) -> DocumentPlanningAnalysis:
    """Inspect extracted roadmap content + user context before asking any planning questions."""
    raw_text = document.extracted_text or ""
    extracted = parse_structured_roadmap(raw_text, filename=document.filename)

    total_topics = sum(len(p.topics) for p in extracted.phases)
    total_projects = sum(len(p.projects) for p in extracted.phases)
    total_items = total_topics + total_projects
    total_objectives = sum(
        len(p.learning_objectives)
        + sum(len(t.learning_objectives) + len(t.checklist) + len(t.subtopics) for t in p.topics)
        + sum(len(pr.requirements) + len(pr.deliverables) + len(pr.checklist) for pr in p.projects)
        for p in extracted.phases
    )

    msg_has_timeline, msg_has_hours, msg_has_focus = _user_text_context(
        user_message, prior_user_messages
    )

    profile_goals = (
        [item.name for item in profile.confirmed_items if item.category == "goal"]
        if profile is not None
        else []
    )
    profile_skills = (
        [
            item.name
            for item in profile.confirmed_items
            if item.category in {"skill", "technology", "language", "knowledge"}
        ]
        if profile is not None
        else []
    )

    has_goals = bool(
        extracted.goals
        or extracted.expected_outcomes
        or extracted.milestones
        or extracted.job_readiness_criteria
        or profile_goals
        or msg_has_focus
    )
    has_timeline = bool(
        extracted.estimated_duration
        or any(p.duration for p in extracted.phases)
        or extracted.schedule_entries
        or msg_has_timeline
    )
    has_schedule = bool(
        extracted.weekly_study_schedule
        or extracted.schedule_entries
        or msg_has_hours
    )
    has_curriculum = len(extracted.phases) >= 1 and total_items >= 2
    is_resume_like = (
        not has_curriculum
        and bool(
            _RESUME_HINTS_PATTERN.search(raw_text)
            or re.search(r"\b(?:cv|resume)\b", document.filename, re.IGNORECASE)
        )
    )

    covered: list[str] = []
    if extracted.title:
        covered.append(f"Title/Subject: {extracted.title}")
    if extracted.goals:
        covered.append(f"Goals ({len(extracted.goals)}): {', '.join(extracted.goals[:4])}")
    elif profile_goals:
        covered.append(f"User Profile Goals: {', '.join(profile_goals[:4])}")
    if extracted.expected_outcomes:
        covered.append(
            f"Expected Outcomes ({len(extracted.expected_outcomes)}): {', '.join(extracted.expected_outcomes[:3])}"
        )
    if extracted.phases:
        phase_summary = "; ".join(
            f"{p.title}" + (f" ({p.duration})" if p.duration else "")
            for p in extracted.phases[:6]
        )
        covered.append(
            f"Structured Phases ({len(extracted.phases)}): {phase_summary}"
        )
    if total_topics or total_projects:
        covered.append(
            f"Modules/Topics ({total_topics}), Practical Projects ({total_projects}), Objectives/Checklist items ({total_objectives})"
        )
    if extracted.estimated_duration:
        covered.append(f"Estimated Duration: {extracted.estimated_duration}")
    if extracted.weekly_study_schedule:
        covered.append(f"Study Schedule: {extracted.weekly_study_schedule}")
    elif extracted.schedule_entries:
        covered.append(f"Schedule Entries: {len(extracted.schedule_entries)} periods defined")
    if extracted.milestones or extracted.job_readiness_criteria:
        covered.append(
            f"Milestones/Readiness Criteria: {len(extracted.milestones) + len(extracted.job_readiness_criteria)} items"
        )
    if extracted.technologies:
        covered.append(f"Document Technologies/Skills: {', '.join(extracted.technologies[:10])}")
    if profile_skills:
        covered.append(f"User Profile Skills: {', '.join(profile_skills[:8])}")

    ambiguities = _collect_ambiguities(extracted, raw_text)
    missing: list[str] = []

    if is_resume_like:
        if not profile_goals and not msg_has_focus and not extracted.goals:
            missing.append("Target learning goal / career track")
        if not has_timeline:
            missing.append("Target timeline or total duration")
        if not has_schedule:
            missing.append("Weekly or daily available study hours")
    else:
        if not has_curriculum:
            missing.append(
                "Structured learning phases or concrete modules/topics (document only provides a brief outline or unorganized notes)"
            )
        if not has_goals and not has_curriculum:
            missing.append("Learning goal or target outcome")
        if not has_timeline and not has_schedule and not (len(extracted.phases) >= 2 and total_items >= 3):
            missing.append("Target timeline and/or weekly study hours")

    # Classify readiness verdict
    if ambiguities:
        status = READINESS_AMBIGUOUS
        missing_or_ambiguous = [*ambiguities, *[m for m in missing if m not in ambiguities]]
    elif has_curriculum and (has_goals or has_timeline or total_projects > 0 or len(extracted.phases) >= 2):
        # A genuine roadmap/curriculum document has structured phases + items and goals/timeline/projects;
        # generate immediately instead of asking redundant planning interview questions.
        if not missing:
            status = READINESS_READY
            missing_or_ambiguous = []
        else:
            status = READINESS_MISSING
            missing_or_ambiguous = missing
    else:
        status = READINESS_MISSING
        missing_or_ambiguous = missing or [
            "Specific roadmap phases, timeline, or study scope beyond the uploaded notes"
        ]

    return DocumentPlanningAnalysis(
        filename=document.filename,
        document_id=document.id,
        extracted=extracted,
        status=status,
        already_covered=tuple(covered),
        missing_or_ambiguous=tuple(missing_or_ambiguous),
        ambiguities=tuple(ambiguities),
    )


def format_document_analysis_for_prompt(
    document: Document,
    analysis: DocumentPlanningAnalysis,
    *,
    max_excerpt_chars: int = 14000,
) -> str:
    """Render compact structured extraction, readiness verdict, and bounded source text for AI dialogue."""
    summary_excerpt = f"Summary: {document.summary}\n" if document.summary else ""
    raw_text = document.extracted_text or ""
    total_items = sum(len(p.topics) + len(p.projects) for p in analysis.extracted.phases)
    is_detailed_roadmap = (
        document.id is not None
        and analysis.status == READINESS_READY
        and (total_items > 6 or len(raw_text) > 4500)
    )

    covered_block = (
        "\n".join(f"  - {item}" for item in analysis.already_covered)
        if analysis.already_covered
        else "  - Minimal structured metadata extracted."
    )
    gaps_block = (
        "\n".join(f"  - {item}" for item in analysis.missing_or_ambiguous)
        if analysis.missing_or_ambiguous
        else "  - None. Essential roadmap structure and context are already provided."
    )

    if is_detailed_roadmap:
        compact_overview = {
            "document_id": document.id,
            "title": analysis.extracted.title,
            "description": analysis.extracted.description,
            "goals": analysis.extracted.goals[:8],
            "expected_outcomes": analysis.extracted.expected_outcomes[:6],
            "estimated_duration": analysis.extracted.estimated_duration,
            "weekly_study_schedule": analysis.extracted.weekly_study_schedule,
            "technologies": analysis.extracted.technologies[:18],
            "milestones": analysis.extracted.milestones[:8],
            "phases": [
                {
                    "order": p.order or idx,
                    "title": p.title,
                    "duration": p.duration,
                    "topics": [t.title for t in p.topics],
                    "projects": [pr.title for pr in p.projects],
                }
                for idx, p in enumerate(analysis.extracted.phases, start=1)
            ],
        }
        structured_block = json.dumps(compact_overview, separators=(",", ":"), ensure_ascii=False)
        excerpt_limit = min(1200, max_excerpt_chars)
        content_excerpt = raw_text[:excerpt_limit]
        directive = (
            "PLANNING READINESS VERDICT: READY TO GENERATE IMMEDIATELY.\n"
            "INSTRUCTIONS FOR AI:\n"
            "- The attached detailed roadmap ALREADY contains sufficient structured information to build the learning journey.\n"
            "- Do NOT ask clarification questions and do NOT output ```planning_questions.\n"
            "- Do NOT hand-type all phases and topics into a huge `create_journey` JSON payload (that is slow and risks truncation).\n"
            f"- Briefly summarize the roadmap phases you inspected, and IMMEDIATELY output ONE compact ```proposal block calling "
            f"`generate_journey_from_document` with `{{\"document_id\": {document.id}, \"title\": \"{analysis.extracted.title}\", \"extra_instructions\": \"<any user tailoring instructions from chat>\"}}` "
            "so Masar's structured pipeline preserves ALL extracted phases, modules, objectives, practical projects, deliverables, and schedules cleanly."
        )
    elif analysis.status == READINESS_READY:
        structured_block = json.dumps(
            analysis.extracted.model_dump(exclude_defaults=True),
            separators=(",", ":"),
            ensure_ascii=False,
        )
        excerpt_limit = min(2500 if analysis.extracted.phases else max_excerpt_chars, max_excerpt_chars)
        content_excerpt = raw_text[:excerpt_limit]
        directive = (
            "PLANNING READINESS VERDICT: READY TO GENERATE IMMEDIATELY.\n"
            "INSTRUCTIONS FOR AI:\n"
            "- The attached document ALREADY contains sufficient structured information to build the learning journey.\n"
            "- Do NOT ask clarification questions and do NOT output ```planning_questions.\n"
            "- Summarize key insights briefly and IMMEDIATELY output a ```proposal block containing `create_journey` "
            "(or `generate_journey_from_document` when document_id is available).\n"
            "- Preserve ALL extracted goals, expected_outcomes, estimated_duration, weekly_study_schedule, target_skills, "
            "phases (including duration, why_it_matters, learning_objectives, recommended_priorities), modules/topics "
            "(item_type, description, objectives, note), and practical projects (item_type='project', description, "
            "project_details, requirements, deliverables, technologies)."
        )
    elif analysis.status == READINESS_AMBIGUOUS:
        structured_block = json.dumps(
            analysis.extracted.model_dump(exclude_defaults=True),
            separators=(",", ":"),
            ensure_ascii=False,
        )
        excerpt_limit = min(4000, max_excerpt_chars)
        content_excerpt = raw_text[:excerpt_limit]
        directive = (
            "PLANNING READINESS VERDICT: AMBIGUOUS — CLARIFY ONLY THE AMBIGUITIES.\n"
            "INSTRUCTIONS FOR AI:\n"
            "- Acknowledge what you read in the document under ALREADY COVERED (never re-ask those details).\n"
            "- Ask ONLY 1 to 3 targeted clarifying questions resolving the specific ambiguities/gaps listed above "
            "(either concise clarifying questions or a focused ```planning_questions block containing ONLY the needed questions)."
        )
    else:
        structured_block = json.dumps(
            analysis.extracted.model_dump(exclude_defaults=True),
            separators=(",", ":"),
            ensure_ascii=False,
        )
        excerpt_limit = min(4500, max_excerpt_chars)
        content_excerpt = raw_text[:excerpt_limit]
        directive = (
            "PLANNING READINESS VERDICT: MISSING ESSENTIAL INFORMATION.\n"
            "INSTRUCTIONS FOR AI:\n"
            "- Acknowledge the document and profile facts shown under ALREADY COVERED (never ask questions whose answers already exist there).\n"
            "- Ask ONLY essential questions for the genuinely missing items listed above (either concise clarifying questions "
            "or a focused ```planning_questions block covering ONLY those missing items)."
        )

    if len(raw_text) > len(content_excerpt):
        content_excerpt += "\n\n[Remaining source text covered in structured extraction above...]"

    return (
        f"### Attached Document Analysis ('{document.filename}', Document #{document.id}, Type: {document.file_type}, Pages: {analysis.extracted.page_count}):\n"
        f"{summary_excerpt}"
        f"ALREADY COVERED IN DOCUMENT / USER CONTEXT:\n{covered_block}\n\n"
        f"GENUINELY MISSING OR AMBIGUOUS ITEMS:\n{gaps_block}\n\n"
        f"{directive}\n\n"
        f"STRUCTURED DOCUMENT EXTRACTION (JSON):\n{structured_block}\n\n"
        f"NORMALIZED DOCUMENT EXCERPT:\n{content_excerpt}\n"
        f"### End Attached Document Analysis"
    )
