"""Structured roadmap document parser preserving hierarchy, explanations, tables, and checklists."""

import re
from pathlib import Path

from masar.application.schemas.document_extraction import (
    ExtractedChecklistItemSchema,
    ExtractedPhaseSchema,
    ExtractedProjectSchema,
    ExtractedRoadmapDocumentSchema,
    ExtractedScheduleEntrySchema,
    ExtractedTopicSchema,
)
from masar.application.services.document_extractor import extract_text_from_bytes

_PAGE_MARKER_RE = re.compile(r"^---\s*Page\s+(\d+)\s*---\s*$", re.IGNORECASE)
_MD_HEADING_RE = re.compile(r"^(#{1,4})\s+(.+?)\s*$")
_PHASE_HEADER_RE = re.compile(
    r"^(?:#{1,4}\s*)?(?P<title>(?:phase|stage|section|part|tier)\s+\d+(?:[:.\-–—]\s*.+|\s+.+)?)\s*$",
    re.IGNORECASE,
)
_WEEK_PHASE_RE = re.compile(
    r"^(?:#{1,4}\s*)?(?P<title>(?:week|weeks|month|months)\s+\d+(?:\s*[-–—to]+\s*\d+)?[:.\-–—]\s*.+)\s*$",
    re.IGNORECASE,
)
_NUMBERED_PHASE_RE = re.compile(
    r"^(?:#{1,4}\s*)?(?P<title>\d+[.)]\s+(?:phase|stage|section|foundations?|core|advanced|deployment|architecture).*)$",
    re.IGNORECASE,
)
_PROJECT_HEADER_RE = re.compile(
    r"^(?:#{1,6}\s*|[-*]\s*)?(?:project|capstone|hands-on project|practical project)\s*(?:\d+)?\s*[:\-–—]\s*(?P<title>.+?)\s*$",
    re.IGNORECASE,
)
_MODULE_HEADER_RE = re.compile(
    r"^(?:#{2,6}\s+)?(?:\d+\.\d+\s+|(?:module|topic|unit|lesson)\s+\d*\s*[:\-–—]\s*)(?P<title>.+?)\s*$",
    re.IGNORECASE,
)
_MD_SUBHEADING_RE = re.compile(r"^#{2,6}\s+(?P<title>.+?)\s*$")
_CHECKLIST_RE = re.compile(r"^(?P<indent>[ \t]*)(?:\[(?P<mark>[ xX✓✔])\])\s+(?P<text>.+?)\s*$")
_BULLET_RE = re.compile(r"^(?P<indent>[ \t]*)[-*•]\s+(?P<text>.+?)\s*$")
_DURATION_INLINE_RE = re.compile(
    r"(?:duration|timeframe|timeline|week range)\s*:\s*(?P<val>.+?)(?:\||$)",
    re.IGNORECASE,
)
_TABLE_SEP_RE = re.compile(r"^[\s|:\-–—]+$")

_KNOWN_TOOL_KEYWORDS: tuple[str, ...] = (
    "Python",
    "FastAPI",
    "Django",
    "Flask",
    "SQLAlchemy",
    "PostgreSQL",
    "SQLite",
    "Redis",
    "Docker",
    "Kubernetes",
    "Git",
    "GitHub Actions",
    "TypeScript",
    "JavaScript",
    "React",
    "Next.js",
    "Tailwind CSS",
    "Pytest",
    "Alembic",
    "Pydantic",
    "Linux",
    "Nginx",
    "AWS",
    "Azure",
    "Terraform",
    "Kafka",
    "RabbitMQ",
    "GraphQL",
    "REST",
    "JWT",
)


def _dedupe_extend(target: list[str], items: list[str]) -> None:
    seen = {existing.lower() for existing in target}
    for raw in items:
        cleaned = raw.strip(" \t.;")
        if not cleaned or len(cleaned) < 2:
            continue
        key = cleaned.lower()
        if key not in seen:
            seen.add(key)
            target.append(cleaned)


def _split_csv_items(raw_value: str) -> list[str]:
    parts = [p.strip(" \t•-*[]") for p in re.split(r"[,;/]", raw_value)]
    return [p for p in parts if p]


def _extract_known_tools(text: str) -> list[str]:
    found: list[str] = []
    lowered = text.lower()
    for tool in _KNOWN_TOOL_KEYWORDS:
        pattern = rf"(?<![a-z0-9]){re.escape(tool.lower())}(?![a-z0-9])"
        if re.search(pattern, lowered):
            found.append(tool)
    return found


def _parse_table_row(line: str) -> list[str] | None:
    if "|" not in line:
        return None
    stripped = line.strip()
    if _TABLE_SEP_RE.match(stripped):
        return None
    cells = [cell.strip() for cell in stripped.strip("|").split("|")]
    non_empty = [cell for cell in cells if cell]
    return non_empty if len(non_empty) >= 2 else None


def _strip_heading_prefix(line: str) -> str:
    match = _MD_HEADING_RE.match(line)
    return match.group(2).strip() if match else line.strip()


def _detect_section_bucket(label: str) -> str | None:
    norm = re.sub(r"[:\-#\s]+", " ", label).strip().lower()
    if norm in ("goals", "learning goals", "journey goals"):
        return "goals"
    if norm in ("expected outcomes", "outcomes", "learning outcomes", "target outcomes"):
        return "outcomes"
    if norm in ("milestones", "key milestones", "checkpoints"):
        return "milestones"
    if norm in ("job readiness", "job-readiness", "job readiness criteria", "readiness criteria"):
        return "readiness"
    if norm in ("priorities", "learning priorities", "recommended priorities"):
        return "priorities"
    if norm in ("recommendations", "study tips", "best practices"):
        return "recommendations"
    if norm in ("weekly study schedule", "weekly schedule", "study schedule", "schedule"):
        return "schedule"
    if norm in ("technologies", "tools", "tech stack", "recommended tools", "technologies & tools"):
        return "technologies"
    if norm in ("learning objectives", "objectives", "phase objectives"):
        return "objectives"
    if norm in ("requirements", "project requirements", "functional requirements"):
        return "requirements"
    if norm in ("deliverables", "project deliverables", "outputs"):
        return "deliverables"
    if norm in ("subtopics", "key concepts", "concepts"):
        return "subtopics"
    if norm in ("why it matters", "rationale", "overview", "summary", "explanation"):
        return "explanation"
    return None


def _fallback_title(filename: str, lines: list[str]) -> str:
    for line in lines:
        stripped = _strip_heading_prefix(line)
        if stripped and not stripped.startswith("[Note:"):
            return stripped[:120]
    if filename:
        return Path(filename).stem.replace("_", " ").replace("-", " ").title() or "Extracted Roadmap"
    return "Extracted Learning Roadmap"


def parse_structured_roadmap(text: str, filename: str = "") -> ExtractedRoadmapDocumentSchema:
    """Parse extracted text (PDF multi-page, Markdown, or plain text) into a structured roadmap."""
    raw_lines = text.splitlines()
    page_count = 1
    lines: list[str] = []
    for raw in raw_lines:
        pm = _PAGE_MARKER_RE.match(raw.strip())
        if pm:
            page_count = max(page_count, int(pm.group(1)))
            continue
        lines.append(raw)

    warnings: list[str] = []
    if not any(line.strip() for line in lines):
        warnings.append("Document contained no parseable text lines.")
        return ExtractedRoadmapDocumentSchema(
            title=_fallback_title(filename, []),
            warnings=warnings,
            page_count=page_count,
        )

    if any("[Note: This PDF appears to be scanned" in line for line in lines):
        warnings.append("PDF appears scanned without an embedded text layer.")
        return ExtractedRoadmapDocumentSchema(
            title=_fallback_title(filename, []),
            description="\n".join(line.strip() for line in lines if line.strip()),
            warnings=warnings,
            page_count=page_count,
        )

    title = ""
    desc_lines: list[str] = []
    goals: list[str] = []
    expected_outcomes: list[str] = []
    estimated_duration = ""
    schedule_lines: list[str] = []
    schedule_entries: list[ExtractedScheduleEntrySchema] = []
    technologies: list[str] = []
    milestones: list[str] = []
    job_readiness: list[str] = []
    global_priorities: list[str] = []
    global_recommendations: list[str] = []
    phases: list[ExtractedPhaseSchema] = []
    raw_sections: list[str] = []

    current_phase: ExtractedPhaseSchema | None = None
    current_topic: ExtractedTopicSchema | None = None
    current_project: ExtractedProjectSchema | None = None
    active_bucket: str | None = None
    table_headers: list[str] = []
    phase_seq = 0

    def _start_phase(raw_title: str) -> ExtractedPhaseSchema:
        nonlocal phase_seq, current_topic, current_project, active_bucket
        phase_seq += 1
        current_topic = None
        current_project = None
        active_bucket = None
        clean_title = _strip_heading_prefix(raw_title)
        duration = ""
        week_match = re.search(
            r"\(([^)]*(?:week|month|day|hour)[^)]*)\)",
            clean_title,
            re.IGNORECASE,
        )
        if week_match:
            duration = week_match.group(1).strip()
        phase = ExtractedPhaseSchema(
            title=clean_title,
            order=phase_seq,
            duration=duration,
        )
        phases.append(phase)
        return phase

    for raw_line in lines:
        stripped = raw_line.strip()
        if not stripped:
            table_headers = []
            continue

        # Grab document title from first non-empty line or H1 heading
        if not title:
            candidate = _strip_heading_prefix(stripped)
            title = re.sub(r"^(?:title|roadmap)\s*:\s*", "", candidate, flags=re.IGNORECASE).strip()
            continue

        # Inline document metadata labels
        dur_match = re.match(
            r"^(?:estimated\s+duration|total\s+duration|duration|timeframe)\s*:\s*(.+)$",
            stripped,
            re.IGNORECASE,
        )
        if dur_match and not _PHASE_HEADER_RE.match(stripped):
            val = dur_match.group(1).strip()
            if current_phase is not None and not current_phase.duration:
                current_phase.duration = val
            elif not estimated_duration:
                estimated_duration = val
            continue

        sched_inline = re.match(
            r"^(?:weekly\s+study\s+schedule|weekly\s+schedule|study\s+schedule)\s*:\s*(.+)$",
            stripped,
            re.IGNORECASE,
        )
        if sched_inline:
            schedule_lines.append(sched_inline.group(1).strip())
            active_bucket = "schedule"
            continue

        # Check explicit Phase / Stage / Section / Week header (never swallow multi-column table rows)
        is_table_line = _parse_table_row(stripped) is not None
        phase_match = (
            None
            if is_table_line
            else (
                _PHASE_HEADER_RE.match(stripped)
                or _WEEK_PHASE_RE.match(stripped)
                or _NUMBERED_PHASE_RE.match(stripped)
            )
        )
        if phase_match and len(stripped) <= 180:
            current_phase = _start_phase(phase_match.group("title"))
            inline_dur = _DURATION_INLINE_RE.search(stripped)
            if inline_dur and not current_phase.duration:
                current_phase.duration = inline_dur.group("val").strip()
            continue

        # Check Practical Project header
        proj_match = _PROJECT_HEADER_RE.match(stripped)
        if proj_match:
            if current_phase is None:
                current_phase = _start_phase("Phase 1: Curriculum")
            current_topic = None
            active_bucket = None
            proj_title = proj_match.group("title").strip()
            proj_order = len(current_phase.topics) + len(current_phase.projects) + 1
            current_project = ExtractedProjectSchema(title=proj_title, order=proj_order)
            current_phase.projects.append(current_project)
            _dedupe_extend(technologies, _extract_known_tools(proj_title))
            _dedupe_extend(current_project.technologies, _extract_known_tools(proj_title))
            continue

        # Check inline labeled list fields like "Technologies: Python, Docker"
        inline_label = re.match(r"^(?:[-*]\s*)?([A-Za-z][A-Za-z &\-/]{1,40})\s*:\s*(.+)$", stripped)
        if inline_label:
            label_key = inline_label.group(1).strip()
            label_val = inline_label.group(2).strip()
            bucket = _detect_section_bucket(label_key)
            if bucket == "technologies":
                items = _split_csv_items(label_val)
                _dedupe_extend(technologies, items)
                if current_project is not None:
                    _dedupe_extend(current_project.technologies, items)
                elif current_topic is not None:
                    _dedupe_extend(current_topic.technologies, items)
                active_bucket = bucket
                continue
            if bucket in ("priorities", "recommendations", "objectives", "goals", "outcomes", "milestones", "readiness", "requirements", "deliverables", "subtopics"):
                items = _split_csv_items(label_val) if "," in label_val or ";" in label_val else [label_val]
                if bucket == "goals":
                    _dedupe_extend(goals, items)
                elif bucket == "outcomes":
                    _dedupe_extend(expected_outcomes, items)
                elif bucket == "milestones":
                    _dedupe_extend(milestones, items)
                elif bucket == "readiness":
                    _dedupe_extend(job_readiness, items)
                elif bucket == "priorities":
                    target = current_phase.priorities if current_phase else global_priorities
                    _dedupe_extend(target, items)
                elif bucket == "recommendations":
                    _dedupe_extend(global_recommendations, items)
                    if current_phase is not None:
                        _dedupe_extend(current_phase.recommendations, items)
                elif bucket == "objectives":
                    if current_topic is not None:
                        _dedupe_extend(current_topic.learning_objectives, items)
                    elif current_phase is not None:
                        _dedupe_extend(current_phase.learning_objectives, items)
                elif bucket == "requirements" and current_project is not None:
                    _dedupe_extend(current_project.requirements, items)
                elif bucket == "deliverables" and current_project is not None:
                    _dedupe_extend(current_project.deliverables, items)
                elif bucket == "subtopics" and current_topic is not None:
                    _dedupe_extend(current_topic.subtopics, items)
                active_bucket = bucket
                continue
            if bucket == "explanation":
                if current_project is not None:
                    current_project.description = (
                        f"{current_project.description} {label_val}".strip()
                    )
                elif current_topic is not None:
                    current_topic.description = f"{current_topic.description} {label_val}".strip()
                elif current_phase is not None:
                    current_phase.explanation = f"{current_phase.explanation} {label_val}".strip()
                else:
                    desc_lines.append(label_val)
                active_bucket = "explanation"
                continue

        # Check heading-only sub-bucket headers (e.g. "## Expected Outcomes", "Deliverables:")
        cleaned_header = _strip_heading_prefix(stripped).rstrip(":")
        header_bucket = _detect_section_bucket(cleaned_header)
        if header_bucket and len(cleaned_header) <= 50:
            active_bucket = header_bucket
            continue

        # Check table rows (from Markdown | col | or layout-spaced PDF columns)
        cells = _parse_table_row(stripped)
        if cells:
            lowered_cells = [c.lower() for c in cells]
            if any(k in " ".join(lowered_cells) for k in ("week", "day", "phase", "topic", "hours", "deliverable", "requirement")):
                # Header row heuristic if cells are short header titles
                if all(len(c) <= 32 for c in cells) and not any(re.search(r"\d+", c) for c in cells):
                    table_headers = lowered_cells
                    continue

            col0 = cells[0]
            col1 = cells[1] if len(cells) > 1 else ""
            col2 = cells[2] if len(cells) > 2 else ""

            if active_bucket == "schedule" or re.match(r"^(?:week|day|mon|tue|wed|thu|fri|sat|sun)\b", col0, re.IGNORECASE):
                schedule_entries.append(
                    ExtractedScheduleEntrySchema(period=col0, focus=col1, hours=col2)
                )
                schedule_lines.append(" — ".join(c for c in cells if c))
                _dedupe_extend(technologies, _extract_known_tools(" ".join(cells)))
                continue

            if current_project is not None:
                text_row = f"{col0}: {col1}" if col1 else col0
                if "deliverable" in " ".join(table_headers) or "deliverable" in col0.lower():
                    _dedupe_extend(current_project.deliverables, [text_row])
                else:
                    _dedupe_extend(current_project.requirements, [text_row])
                _dedupe_extend(current_project.technologies, _extract_known_tools(" ".join(cells)))
                _dedupe_extend(technologies, _extract_known_tools(" ".join(cells)))
                continue

            # Table inside a phase defining structured module/topic rows
            if current_phase is not None:
                topic_order = len(current_phase.topics) + len(current_phase.projects) + 1
                row_desc = " — ".join(c for c in cells[1:] if c)
                row_tools = _extract_known_tools(" ".join(cells))
                _dedupe_extend(technologies, row_tools)
                current_phase.topics.append(
                    ExtractedTopicSchema(
                        title=col0[:100],
                        item_type="module",
                        order=topic_order,
                        description=row_desc,
                        technologies=row_tools,
                    )
                )
                continue

        # Check Checklist lines (`[ ] ...`, `[x] ...`)
        check_match = _CHECKLIST_RE.match(raw_line)
        if check_match:
            checked = check_match.group("mark").lower() in ("x", "✓", "✔")
            item_text = check_match.group("text").strip()
            _dedupe_extend(technologies, _extract_known_tools(item_text))
            checklist_entry = ExtractedChecklistItemSchema(text=item_text, checked=checked)
            if current_project is not None:
                current_project.checklist.append(checklist_entry)
                _dedupe_extend(current_project.requirements, [item_text])
            elif current_topic is not None:
                current_topic.checklist.append(checklist_entry)
                _dedupe_extend(current_topic.learning_objectives, [item_text])
            elif current_phase is not None:
                _dedupe_extend(current_phase.learning_objectives, [item_text])
            else:
                _dedupe_extend(goals, [item_text])
            continue

        # Check Topic / Module headers (`## Module 1: ...`, `### ...`, `1.1 ...`)
        mod_match = _MODULE_HEADER_RE.match(stripped) or _MD_SUBHEADING_RE.match(stripped)
        if mod_match and not header_bucket:
            if current_phase is None:
                current_phase = _start_phase("Phase 1: Core Curriculum")
            current_project = None
            active_bucket = None
            mod_title = _strip_heading_prefix(mod_match.group("title"))
            mod_tools = _extract_known_tools(mod_title)
            _dedupe_extend(technologies, mod_tools)
            current_topic = ExtractedTopicSchema(
                title=mod_title[:100],
                item_type="module",
                order=len(current_phase.topics) + len(current_phase.projects) + 1,
                technologies=mod_tools,
            )
            current_phase.topics.append(current_topic)
            continue

        # Check Bullet lists (`- ...`, `* ...`)
        bullet_match = _BULLET_RE.match(raw_line)
        if bullet_match:
            indent_len = len(bullet_match.group("indent"))
            bullet_text = bullet_match.group("text").strip()
            _dedupe_extend(technologies, _extract_known_tools(bullet_text))

            if active_bucket == "goals":
                _dedupe_extend(goals, [bullet_text])
            elif active_bucket == "outcomes":
                _dedupe_extend(expected_outcomes, [bullet_text])
            elif active_bucket == "milestones":
                _dedupe_extend(milestones, [bullet_text])
            elif active_bucket == "readiness":
                _dedupe_extend(job_readiness, [bullet_text])
            elif active_bucket == "priorities":
                target = current_phase.priorities if current_phase else global_priorities
                _dedupe_extend(target, [bullet_text])
            elif active_bucket == "recommendations":
                _dedupe_extend(global_recommendations, [bullet_text])
                if current_phase is not None:
                    _dedupe_extend(current_phase.recommendations, [bullet_text])
            elif active_bucket == "technologies":
                _dedupe_extend(technologies, _split_csv_items(bullet_text))
                if current_project is not None:
                    _dedupe_extend(current_project.technologies, _split_csv_items(bullet_text))
            elif active_bucket == "schedule":
                schedule_lines.append(bullet_text)
            elif active_bucket == "deliverables" and current_project is not None:
                _dedupe_extend(current_project.deliverables, [bullet_text])
            elif active_bucket == "requirements" and current_project is not None:
                _dedupe_extend(current_project.requirements, [bullet_text])
            elif active_bucket == "objectives":
                if current_topic is not None:
                    _dedupe_extend(current_topic.learning_objectives, [bullet_text])
                elif current_phase is not None:
                    _dedupe_extend(current_phase.learning_objectives, [bullet_text])
            elif current_project is not None:
                _dedupe_extend(current_project.requirements, [bullet_text])
            elif current_topic is not None and indent_len >= 2:
                _dedupe_extend(current_topic.subtopics, [bullet_text])
            elif current_topic is not None:
                _dedupe_extend(current_topic.subtopics, [bullet_text])
            elif current_phase is not None:
                # Top-level bullet inside a phase acts as a topic/module if no active bucket overrides
                topic_tools = _extract_known_tools(bullet_text)
                current_topic = ExtractedTopicSchema(
                    title=bullet_text[:100],
                    item_type="topic",
                    order=len(current_phase.topics) + len(current_phase.projects) + 1,
                    technologies=topic_tools,
                )
                current_phase.topics.append(current_topic)
            else:
                _dedupe_extend(goals, [bullet_text])
            continue

        # Prose paragraphs: preserve full explanations at the right hierarchy level!
        prose_tools = _extract_known_tools(stripped)
        _dedupe_extend(technologies, prose_tools)
        if active_bucket == "schedule":
            schedule_lines.append(stripped)
        elif current_project is not None:
            current_project.description = (
                f"{current_project.description}\n{stripped}".strip()
                if current_project.description
                else stripped
            )
            _dedupe_extend(current_project.technologies, prose_tools)
        elif current_topic is not None:
            current_topic.description = (
                f"{current_topic.description}\n{stripped}".strip()
                if current_topic.description
                else stripped
            )
            _dedupe_extend(current_topic.technologies, prose_tools)
        elif current_phase is not None:
            current_phase.explanation = (
                f"{current_phase.explanation}\n{stripped}".strip()
                if current_phase.explanation
                else stripped
            )
        else:
            desc_lines.append(stripped)

    if not phases:
        warnings.append("No explicit learning phases detected; content preserved in description/raw sections.")
        if desc_lines:
            raw_sections.append("\n".join(desc_lines))

    return ExtractedRoadmapDocumentSchema(
        title=title or _fallback_title(filename, lines),
        description="\n".join(desc_lines).strip(),
        goals=goals,
        expected_outcomes=expected_outcomes,
        estimated_duration=estimated_duration,
        weekly_study_schedule="\n".join(schedule_lines).strip(),
        schedule_entries=schedule_entries,
        technologies=technologies,
        milestones=milestones,
        job_readiness_criteria=job_readiness,
        priorities=global_priorities,
        recommendations=global_recommendations,
        phases=phases,
        raw_sections=raw_sections,
        warnings=warnings,
        page_count=page_count,
    )


def extract_structured_document_from_bytes(
    content_bytes: bytes,
    filename: str,
) -> ExtractedRoadmapDocumentSchema:
    """Extract normalized text from document bytes and parse into structured roadmap hierarchy."""
    _, extracted_text = extract_text_from_bytes(content_bytes, filename)
    return parse_structured_roadmap(extracted_text, filename=filename)
