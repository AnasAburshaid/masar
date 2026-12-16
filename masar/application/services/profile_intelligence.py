"""Deterministic Profile Intelligence analyzer for completeness, quality checks, and activity insights."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
import re
from typing import Optional

from masar.domain.models.document import Document
from masar.domain.models.profile import LearningProfile, ProfileActivity, ProfileItem

CANONICAL_INTELLIGENCE_ALIASES = {
    "csharp": "c#",
    "cpp": "c++",
    "fsharp": "f#",
    "nodejs": "node",
    "node": "node",
    "postgres": "postgresql",
    "postgresql": "postgresql",
    "k8s": "kubernetes",
    "ts": "typescript",
    "js": "javascript",
    "reactjs": "react",
    "vuejs": "vue",
    "angularjs": "angular",
    "nextjs": "next",
}

SKILL_CATEGORIES = {"skill", "technology", "language", "knowledge"}


@dataclass
class CompletenessSection:
    """Transparent status of one meaningful section of the Knowledge Profile."""

    id: str
    label: str
    status: str  # "complete" | "partial" | "missing"
    summary: str
    detail: str
    action_label: Optional[str] = None
    action_section: Optional[str] = None


@dataclass
class ProfileCompletenessReport:
    """Transparent section-based profile completeness overview (never inflated by item count)."""

    score: int
    strong_sections: int
    partial_sections: int
    missing_sections: int
    total_sections: int
    sections: list[CompletenessSection] = field(default_factory=list)


@dataclass
class ProfileMaintenanceSuggestion:
    """Reviewable quality, duplicate, freshness, or conflict suggestion."""

    id: str
    kind: str  # "duplicate" | "missing_details" | "needs_update" | "conflict"
    severity: str  # "info" | "warning"
    title: str
    description: str
    item_ids: list[int] = field(default_factory=list)
    recommended_action: str = ""


@dataclass
class ProfileTimelineSummary:
    """Summary counts distinguishing current, historical, confirmed, and pending entries."""

    current_count: int
    historical_count: int
    confirmed_count: int
    pending_count: int


@dataclass
class ProfileIntelligenceReport:
    """Complete Profile Intelligence bundle returned by ProfileService."""

    completeness: ProfileCompletenessReport
    suggestions: list[ProfileMaintenanceSuggestion]
    timeline: ProfileTimelineSummary
    activities: list[ProfileActivity]


def _canonical_token(name: str) -> str:
    cleaned = re.sub(r"[\s._-]+", "", name.strip().lower())
    if cleaned.endswith("js") and len(cleaned) > 3 and cleaned not in {"nodejs", "reactjs", "vuejs", "angularjs", "nextjs"}:
        cleaned = cleaned[:-2]
    return CANONICAL_INTELLIGENCE_ALIASES.get(cleaned, cleaned)


def is_item_current(item: ProfileItem) -> bool:
    """Classify whether an item represents current/active focus vs historical background."""
    if item.status == "completed":
        return False
    if item.status == "paused":
        return False
    if item.is_current or item.status in {"active", "in_progress"}:
        return True
    if item.category in SKILL_CATEGORIES and not item.end_date:
        return True
    if item.category == "goal" and item.status is None:
        return True
    return False


def _evaluate_completeness(profile: LearningProfile) -> ProfileCompletenessReport:
    confirmed = profile.confirmed_items
    bio = (profile.bio or "").strip()

    # 1. Professional summary
    if len(bio) >= 20:
        summary_sec = CompletenessSection(
            id="summary",
            label="Professional Summary",
            status="complete",
            summary="Clear background summary provided.",
            detail="AI Mentor and roadmaps use your summary for calibration.",
        )
    elif len(bio) > 0:
        summary_sec = CompletenessSection(
            id="summary",
            label="Professional Summary",
            status="partial",
            summary="Summary is very short.",
            detail="Expand your bio with current focus and target engineering level.",
            action_label="Edit summary",
            action_section="overview",
        )
    else:
        summary_sec = CompletenessSection(
            id="summary",
            label="Professional Summary",
            status="missing",
            summary="Not added yet.",
            detail="Add a concise summary of your role, experience, and technical direction.",
            action_label="Add summary",
            action_section="overview",
        )

    # 2. Skills & technologies
    skills = [i for i in confirmed if i.category in SKILL_CATEGORIES]
    rich_skills = [i for i in skills if i.level or i.description or i.duration]
    if rich_skills:
        skills_sec = CompletenessSection(
            id="skills",
            label="Skills & Technologies",
            status="complete",
            summary=f"{len(skills)} confirmed technical entries with proficiency context.",
            detail="Proficiency and context help tailor assessments and revision difficulty.",
        )
    elif skills:
        skills_sec = CompletenessSection(
            id="skills",
            label="Skills & Technologies",
            status="partial",
            summary=f"{len(skills)} skills listed without proficiency levels.",
            detail="Adding mastery levels clarifies strengths vs learning targets.",
            action_label="Refine skills",
            action_section="skills",
        )
    else:
        skills_sec = CompletenessSection(
            id="skills",
            label="Skills & Technologies",
            status="missing",
            summary="No confirmed skills yet.",
            detail="Add core languages, frameworks, or concepts you already know.",
            action_label="Add skill",
            action_section="skills",
        )

    # 3. Work experience
    exps = [i for i in confirmed if i.category == "experience"]
    rich_exps = [
        i
        for i in exps
        if (i.organization or i.role)
        and (i.description or i.highlights or i.start_date or i.duration)
    ]
    if rich_exps:
        exp_sec = CompletenessSection(
            id="experience",
            label="Work Experience",
            status="complete",
            summary=f"{len(exps)} structured experience {('entry' if len(exps) == 1 else 'entries')}.",
            detail="Roles and practical responsibilities anchor mentor recommendations.",
        )
    elif exps:
        exp_sec = CompletenessSection(
            id="experience",
            label="Work Experience",
            status="partial",
            summary=f"{len(exps)} experience {('entry needs' if len(exps) == 1 else 'entries need')} role, dates, or summary.",
            detail="Include organization, dates, or responsibilities for stronger context.",
            action_label="Update experience",
            action_section="experience",
        )
    else:
        exp_sec = CompletenessSection(
            id="experience",
            label="Work Experience",
            status="missing",
            summary="No work experience recorded.",
            detail="Add jobs, internships, or freelance roles if applicable.",
            action_label="Add experience",
            action_section="experience",
        )

    # 4. Projects
    projects = [i for i in confirmed if i.category == "project"]
    rich_projects = [
        i for i in projects if i.description or i.highlights or i.tools_used
    ]
    if rich_projects:
        proj_sec = CompletenessSection(
            id="projects",
            label="Projects",
            status="complete",
            summary=f"{len(projects)} applied {('project' if len(projects) == 1 else 'projects')} documented.",
            detail="Stack and contribution highlights show how skills are applied.",
        )
    elif projects:
        proj_sec = CompletenessSection(
            id="projects",
            label="Projects",
            status="partial",
            summary=f"{len(projects)} {('project lacks' if len(projects) == 1 else 'projects lack')} description or tools.",
            detail="Add what you built and the technologies used.",
            action_label="Update projects",
            action_section="projects",
        )
    else:
        proj_sec = CompletenessSection(
            id="projects",
            label="Projects",
            status="missing",
            summary="No projects added yet.",
            detail="Document built applications, coursework systems, or open-source work.",
            action_label="Add project",
            action_section="projects",
        )

    # 5. Education & certifications
    edus = [i for i in confirmed if i.category == "education"]
    rich_edus = [i for i in edus if i.organization or i.role or i.description]
    if rich_edus:
        edu_sec = CompletenessSection(
            id="education",
            label="Education & Certifications",
            status="complete",
            summary=f"{len(edus)} academic or certification {('record' if len(edus) == 1 else 'records')}.",
            detail="Institution and credential metadata are clearly documented.",
        )
    elif edus:
        edu_sec = CompletenessSection(
            id="education",
            label="Education & Certifications",
            status="partial",
            summary=f"{len(edus)} education {('entry misses' if len(edus) == 1 else 'entries miss')} institution or field.",
            detail="Add university, issuer, or qualification details.",
            action_label="Update education",
            action_section="education",
        )
    else:
        edu_sec = CompletenessSection(
            id="education",
            label="Education & Certifications",
            status="missing",
            summary="No degrees or certifications recorded.",
            detail="Include university degrees, bootcamps, or technical certifications.",
            action_label="Add education",
            action_section="education",
        )

    # 6. Career goals
    goals = [i for i in confirmed if i.category == "goal"]
    active_rich_goals = [
        i
        for i in goals
        if i.status != "completed"
        and i.status != "paused"
        and (i.description or i.end_date or i.highlights or i.is_current)
    ]
    if active_rich_goals:
        goal_sec = CompletenessSection(
            id="goals",
            label="Career Goals",
            status="complete",
            summary=f"{len(goals)} career/learning {('goal' if len(goals) == 1 else 'goals')} defined.",
            detail="Active targets guide AI Mentor roadmap prioritization.",
        )
    elif goals:
        goal_sec = CompletenessSection(
            id="goals",
            label="Career Goals",
            status="partial",
            summary="Goals lack an active target timeframe or context.",
            detail="Add target timeframes or activate an upcoming goal.",
            action_label="Refine goals",
            action_section="goals",
        )
    else:
        goal_sec = CompletenessSection(
            id="goals",
            label="Career Goals",
            status="missing",
            summary="No learning or career goals set.",
            detail="Define target roles or milestones you are working toward.",
            action_label="Add goal",
            action_section="goals",
        )

    sections = [summary_sec, skills_sec, exp_sec, proj_sec, edu_sec, goal_sec]
    strong = sum(1 for s in sections if s.status == "complete")
    partial = sum(1 for s in sections if s.status == "partial")
    missing = sum(1 for s in sections if s.status == "missing")
    total_points = strong * 1.0 + partial * 0.5
    score = round((total_points / len(sections)) * 100)

    return ProfileCompletenessReport(
        score=score,
        strong_sections=strong,
        partial_sections=partial,
        missing_sections=missing,
        total_sections=len(sections),
        sections=sections,
    )


def _detect_maintenance_suggestions(
    profile: LearningProfile,
    current_year: int,
) -> list[ProfileMaintenanceSuggestion]:
    suggestions: list[ProfileMaintenanceSuggestion] = []
    confirmed = profile.confirmed_items
    inferred = profile.inferred_items
    all_items = profile.items

    # 1. Potential duplicates & cross-source conflicts
    by_canon: dict[str, list[ProfileItem]] = {}
    for item in all_items:
        key = _canonical_token(item.name)
        if not key:
            continue
        by_canon.setdefault(key, []).append(item)

    seen_pair_keys: set[tuple[int, int]] = set()
    for items_group in by_canon.values():
        if len(items_group) < 2:
            continue
        for idx, left in enumerate(items_group):
            for right in items_group[idx + 1 :]:
                left_id = left.id or 0
                right_id = right.id or 0
                pair_key = (min(left_id, right_id), max(left_id, right_id))
                if pair_key in seen_pair_keys:
                    continue
                seen_pair_keys.add(pair_key)

                same_domain = (left.category == right.category) or (
                    left.category in SKILL_CATEGORIES and right.category in SKILL_CATEGORIES
                )
                if not same_domain:
                    continue

                # Conflict vs duplicate distinction
                diffs: list[str] = []
                if left.level and right.level and left.level != right.level:
                    diffs.append(f"level ('{left.level}' vs '{right.level}')")
                if (
                    left.organization
                    and right.organization
                    and left.organization.lower() != right.organization.lower()
                ):
                    diffs.append(
                        f"organization ('{left.organization}' vs '{right.organization}')"
                    )
                if (
                    left.status
                    and right.status
                    and left.status != right.status
                ):
                    diffs.append(f"status ('{left.status}' vs '{right.status}')")

                if diffs:
                    suggestions.append(
                        ProfileMaintenanceSuggestion(
                            id=f"conflict-{pair_key[0]}-{pair_key[1]}",
                            kind="conflict",
                            severity="warning",
                            title=f"Conflicting details for '{left.name}'",
                            description=(
                                f"Two entries ({left.source_type} vs {right.source_type}) disagree on "
                                + ", ".join(diffs)
                                + ". Review before keeping both or updating."
                            ),
                            item_ids=[i for i in (left.id, right.id) if i is not None],
                            recommended_action="Compare and update or dismiss duplicate draft",
                        )
                    )
                else:
                    suggestions.append(
                        ProfileMaintenanceSuggestion(
                            id=f"dup-{pair_key[0]}-{pair_key[1]}",
                            kind="duplicate",
                            severity="info",
                            title=f"Possible duplicate: '{left.name}' & '{right.name}'",
                            description=(
                                f"Both '{left.name}' ({left.category}) and '{right.name}' ({right.category}) "
                                "appear to refer to the same topic."
                            ),
                            item_ids=[i for i in (left.id, right.id) if i is not None],
                            recommended_action="Review and merge or remove the extra entry",
                        )
                    )

    # 2. Missing important details on rich structured categories
    for item in confirmed:
        if item.category == "experience" and (
            not item.organization or (not item.description and not item.highlights)
        ):
            suggestions.append(
                ProfileMaintenanceSuggestion(
                    id=f"details-exp-{item.id}",
                    kind="missing_details",
                    severity="info",
                    title=f"Add context to experience '{item.name}'",
                    description=(
                        "Adding company/organization and key responsibilities makes work history much more useful for AI recommendations."
                    ),
                    item_ids=[item.id] if item.id else [],
                    recommended_action="Edit experience details",
                )
            )
        elif item.category == "project" and (
            not item.description and not item.highlights and not item.tools_used
        ):
            suggestions.append(
                ProfileMaintenanceSuggestion(
                    id=f"details-proj-{item.id}",
                    kind="missing_details",
                    severity="info",
                    title=f"Project '{item.name}' needs summary or tools",
                    description=(
                        "Include a short description or technologies applied in this project."
                    ),
                    item_ids=[item.id] if item.id else [],
                    recommended_action="Edit project details",
                )
            )
        elif item.category == "education" and (not item.organization or not item.role):
            suggestions.append(
                ProfileMaintenanceSuggestion(
                    id=f"details-edu-{item.id}",
                    kind="missing_details",
                    severity="info",
                    title=f"Complete education entry '{item.name}'",
                    description="Specify the institution/issuer and qualification/field of study.",
                    item_ids=[item.id] if item.id else [],
                    recommended_action="Edit education details",
                )
            )

    # Group unrated confirmed skills concisely so UI stays clutter-free
    unleveled_skills = [
        i
        for i in confirmed
        if i.category in {"skill", "technology", "language"} and not i.level
    ]
    if unleveled_skills:
        preview_names = ", ".join(i.name for i in unleveled_skills[:4])
        extra = (
            f" (+{len(unleveled_skills) - 4} more)"
            if len(unleveled_skills) > 4
            else ""
        )
        suggestions.append(
            ProfileMaintenanceSuggestion(
                id="details-unleveled-skills",
                kind="missing_details",
                severity="info",
                title=f"{len(unleveled_skills)} skills missing proficiency level",
                description=f"Entries without a level: {preview_names}{extra}.",
                item_ids=[i.id for i in unleveled_skills[:5] if i.id],
                recommended_action="Set proficiency levels in Skills & Tech",
            )
        )

    # 3. Information that may need updating (without penalizing valid historical experience!)
    year_re = re.compile(r"\b(20\d{2})\b")
    for item in confirmed:
        if (
            item.category == "goal"
            and item.status in {None, "active", "in_progress"}
            and item.end_date
        ):
            years = [int(y) for y in year_re.findall(item.end_date)]
            if years and max(years) < current_year:
                suggestions.append(
                    ProfileMaintenanceSuggestion(
                        id=f"update-goal-{item.id}",
                        kind="needs_update",
                        severity="info",
                        title=f"Review goal target date for '{item.name}'",
                        description=(
                            f"Target timeframe '{item.end_date}' appears to be in the past while status is still active."
                        ),
                        item_ids=[item.id] if item.id else [],
                        recommended_action="Mark completed or update timeframe",
                    )
                )

    current_exps = [
        i for i in confirmed if i.category == "experience" and i.is_current
    ]
    if len(current_exps) >= 2:
        suggestions.append(
            ProfileMaintenanceSuggestion(
                id="update-multiple-current-exp",
                kind="needs_update",
                severity="info",
                title=f"{len(current_exps)} roles marked as current",
                description=(
                    "Multiple experience entries are marked 'Current'. Verify whether any previous role should have an end date."
                ),
                item_ids=[i.id for i in current_exps if i.id],
                recommended_action="Review current experience timeline",
            )
        )

    if len(inferred) > 0:
        suggestions.append(
            ProfileMaintenanceSuggestion(
                id="pending-review-queue",
                kind="needs_update",
                severity="info",
                title=f"{len(inferred)} extracted items awaiting review",
                description="Confirm accurate AI-extracted details or dismiss unwanted drafts.",
                item_ids=[i.id for i in inferred[:6] if i.id],
                recommended_action="Open pending review queue",
            )
        )

    return suggestions[:12]


def _synthesize_fallback_activities(
    profile: LearningProfile,
    documents: list[Document],
    limit: int = 20,
) -> list[ProfileActivity]:
    """Generate baseline historical activity entries when legacy accounts lack explicit logs."""
    derived: list[ProfileActivity] = []
    for doc in documents[:10]:
        derived.append(
            ProfileActivity(
                id=None,
                user_id=profile.user_id,
                event_type=(
                    "document_extracted"
                    if doc.extraction_status == "extracted"
                    else "document_uploaded"
                ),
                description=f"Uploaded document '{doc.filename}' ({doc.file_type})",
                document_id=doc.id,
                created_at=doc.last_extracted_at or doc.created_at,
            )
        )

    recent_items = sorted(
        profile.confirmed_items,
        key=lambda i: i.updated_at or i.created_at,
        reverse=True,
    )[:10]
    for item in recent_items:
        is_edited = item.updated_at is not None and item.updated_at > item.created_at
        derived.append(
            ProfileActivity(
                id=None,
                user_id=profile.user_id,
                event_type="item_updated" if is_edited else "item_added",
                description=(
                    f"Updated {item.category} '{item.name}'"
                    if is_edited
                    else f"Added {item.category} '{item.name}'"
                ),
                category=item.category,
                item_id=item.id,
                created_at=item.updated_at or item.created_at,
            )
        )

    derived.sort(key=lambda a: a.created_at, reverse=True)
    return derived[:limit]


def analyze_profile_intelligence(
    profile: LearningProfile,
    documents: list[Document],
    activities: list[ProfileActivity],
    *,
    current_year: Optional[int] = None,
) -> ProfileIntelligenceReport:
    """Compute completeness, maintenance checks, timeline stats, and activity history."""
    resolved_year = current_year or datetime.now(timezone.utc).year
    completeness = _evaluate_completeness(profile)
    suggestions = _detect_maintenance_suggestions(profile, current_year=resolved_year)

    current_count = sum(1 for i in profile.confirmed_items if is_item_current(i))
    historical_count = len(profile.confirmed_items) - current_count

    timeline = ProfileTimelineSummary(
        current_count=current_count,
        historical_count=historical_count,
        confirmed_count=len(profile.confirmed_items),
        pending_count=len(profile.inferred_items),
    )

    resolved_activities = (
        activities
        if activities
        else _synthesize_fallback_activities(profile, documents)
    )

    return ProfileIntelligenceReport(
        completeness=completeness,
        suggestions=suggestions,
        timeline=timeline,
        activities=resolved_activities,
    )
