"""Application service assembling verified Knowledge Profile data for PDF export."""

from datetime import date, datetime, timezone
import re
from typing import Optional
from urllib.parse import urlparse

from masar.application.interfaces.pdf import (
    ProfileExportDocument,
    ProfileExportGlanceGroup,
    ProfileExportRecord,
    ProfileExportSkillEntry,
    ProfileExportSkillGroup,
    ProfileLink,
    ProfilePdfRenderer,
)
from masar.application.interfaces.repositories.document_repository import (
    DocumentRepository,
)
from masar.application.services.profile_export_rules import (
    CANONICAL_MERGED_LABELS,
    canonical_display_key,
    clean_stale_education_highlight,
    deduplicate_and_group_skills,
    derive_record_status,
    format_skill_display_name,
    timeline_sort_key,
)
from masar.application.services.profile_service import ProfileService
from masar.domain.models.document import Document
from masar.domain.models.profile import LearningProfile, ProfileItem
from masar.domain.models.user import User

_MARKDOWN_LINK_RE = re.compile(
    r"\[(?P<label>[^\]]{1,80})\]\((?P<url>https?://[^\s\)\]>\"']+)\)",
    re.IGNORECASE,
)
_URL_RE = re.compile(
    r"(?:https?://[^\s<>\"'\)\]]+|(?:www\.)?(?:github\.com|linkedin\.com|gitlab\.com|bitbucket\.org)/[^\s<>\"'\)\]]+)",
    re.IGNORECASE,
)
_LABELED_PORTFOLIO_RE = re.compile(
    r"(?:portfolio|website|homepage|personal\s+site|blog)\s*[:\-]\s*(https?://[^\s<>\"'\)\]]+)",
    re.IGNORECASE,
)
_IGNORED_HOSTS = {
    "www.w3.org",
    "w3.org",
    "schemas.openxmlformats.org",
    "schemas.microsoft.com",
    "ns.adobe.com",
    "purl.org",
}
_NON_PROFILE_GITHUB_PATHS = {
    "about",
    "collections",
    "contact",
    "enterprise",
    "explore",
    "features",
    "issues",
    "login",
    "marketplace",
    "orgs",
    "pricing",
    "pulls",
    "search",
    "security",
    "settings",
    "sponsors",
    "topics",
    "trending",
}

_SKILL_CATEGORIES = {"skill", "technology", "language", "knowledge"}
_GLANCE_MAX_PER_GROUP = 6


def _strip_trailing_url_punctuation(raw_url: str) -> str:
    """Trim trailing punctuation from inline URLs while preserving balanced parentheses."""
    url = raw_url.strip()
    while url and url[-1] in ".,;:!?\"'<>]":
        url = url[:-1]
    while url.endswith(")") and url.count("(") < url.count(")"):
        url = url[:-1]
    return url


def _normalize_url(raw_url: str) -> Optional[str]:
    """Normalize a raw HTTP(S) or bare host URL and reject noisy XML/schema namespaces."""
    cleaned = _strip_trailing_url_punctuation(raw_url)
    if not cleaned:
        return None
    if not re.match(r"^https?://", cleaned, re.IGNORECASE):
        cleaned = f"https://{cleaned}"
    parsed = urlparse(cleaned)
    host = (parsed.hostname or "").lower()
    if not host or "." not in host or host in _IGNORED_HOSTS:
        return None
    return cleaned


def _format_display_url(url: str) -> str:
    """Return a clean human-readable representation of a normalized URL."""
    stripped = re.sub(r"^https?://(?:www\.)?", "", url, flags=re.IGNORECASE)
    return stripped.rstrip("/")


def _canonical_url_key(url: str) -> str:
    """Produce a deduplication key for comparing URLs case-insensitively."""
    return re.sub(r"^https?://(?:www\.)?", "", url, flags=re.IGNORECASE).rstrip("/").lower()


def _classify_link_label(
    url: str,
    *,
    explicit_label: Optional[str] = None,
    default_label: str = "Link",
) -> str:
    """Determine a concise label for a URL such as GitHub, LinkedIn, or explicit caption."""
    host = (urlparse(url).hostname or "").lower()
    if host.endswith("github.com"):
        return "GitHub"
    if host.endswith("linkedin.com"):
        return "LinkedIn"
    if host.endswith("gitlab.com"):
        return "GitLab"
    if host.endswith("bitbucket.org"):
        return "Bitbucket"
    if explicit_label:
        clean_label = explicit_label.strip()
        if (
            clean_label
            and clean_label.lower() not in {"link", "url", "website", "here", "click here"}
            and not re.match(r"^https?://", clean_label, re.IGNORECASE)
        ):
            return clean_label
    return default_label


def extract_links_from_text(
    text: Optional[str],
    *,
    default_label: str = "Link",
) -> list[ProfileLink]:
    """Extract and deduplicate HTTP(S) and well-known code/profile URLs from free text."""
    if not text or not text.strip():
        return []

    links: list[ProfileLink] = []
    seen_keys: set[str] = set()

    for md_match in _MARKDOWN_LINK_RE.finditer(text):
        normalized = _normalize_url(md_match.group("url"))
        if not normalized:
            continue
        key = _canonical_url_key(normalized)
        if key in seen_keys:
            continue
        seen_keys.add(key)
        label = _classify_link_label(
            normalized,
            explicit_label=md_match.group("label"),
            default_label=default_label,
        )
        links.append(
            ProfileLink(
                label=label,
                url=normalized,
                display_text=_format_display_url(normalized),
            )
        )

    for url_match in _URL_RE.finditer(text):
        normalized = _normalize_url(url_match.group(0))
        if not normalized:
            continue
        key = _canonical_url_key(normalized)
        if key in seen_keys:
            continue
        seen_keys.add(key)
        label = _classify_link_label(normalized, default_label=default_label)
        links.append(
            ProfileLink(
                label=label,
                url=normalized,
                display_text=_format_display_url(normalized),
            )
        )

    return links


def _is_personal_profile_url(url: str) -> bool:
    """Return True when a URL points to a personal GitHub/LinkedIn/GitLab profile page."""
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    segments = [seg for seg in parsed.path.split("/") if seg]
    if host.endswith("github.com") or host.endswith("gitlab.com") or host.endswith("bitbucket.org"):
        return len(segments) == 1 and segments[0].lower() not in _NON_PROFILE_GITHUB_PATHS
    if host.endswith("linkedin.com"):
        return len(segments) >= 2 and segments[0].lower() in {"in", "pub"}
    return False


def format_profile_display_name(email: Optional[str]) -> str:
    """Derive a clean Title-Case display name from an email local part."""
    cleaned_email = (email or "").strip()
    if not cleaned_email or "@" not in cleaned_email:
        return "Developer Profile"
    local_part = cleaned_email.split("@", 1)[0].strip()
    if not local_part:
        return "Developer Profile"
    camel_split = re.sub(r"([a-z])([A-Z])", r"\1 \2", local_part)
    tokens = [part.strip() for part in re.split(r"[\s._-]+", camel_split) if part.strip()]
    if not tokens:
        return "Developer Profile"
    return " ".join(word[0].upper() + word[1:] for word in tokens)


def build_export_filename(email: Optional[str]) -> str:
    """Build a safe ASCII PDF download filename derived from the user's display name."""
    display = format_profile_display_name(email).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", display).strip("-")
    if not slug or slug == "developer-profile":
        return "masar-knowledge-profile.pdf"
    return f"{slug}-knowledge-profile.pdf"


def format_timeframe(item: ProfileItem) -> Optional[str]:
    """Format date range and duration cleanly without repeating identical ranges."""
    start = re.sub(r"\s+", " ", (item.start_date or "").strip())
    end = "Present" if item.is_current else re.sub(r"\s+", " ", (item.end_date or "").strip())

    if start and end:
        date_range = start if start.lower() == end.lower() else f"{start} - {end}"
    else:
        date_range = start or end

    duration = re.sub(r"\s+", " ", (item.duration or "").strip())
    if not date_range and not duration:
        return None
    if not date_range:
        return duration
    if not duration:
        return date_range

    norm_range = re.sub(r"[\s\-–—]+", " ", date_range.lower()).strip()
    norm_dur = re.sub(r"[\s\-–—]+", " ", duration.lower()).strip()
    if norm_range == norm_dur or norm_range in norm_dur:
        return duration
    if norm_dur in norm_range:
        return date_range

    clean_duration = duration.strip("() ")
    return f"{date_range} · {clean_duration}"


def _split_bio_headline_and_summary(bio: Optional[str]) -> tuple[Optional[str], Optional[str]]:
    """Split profile bio into a crisp header headline and/or 2-3 line summary without duplication."""
    if not bio or not bio.strip():
        return None, None
    raw = bio.strip()
    lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    if len(lines) >= 2 and len(lines[0]) <= 140:
        return lines[0], " ".join(lines[1:])

    single = re.sub(r"\s+", " ", raw)
    # Tagline-style bio (piped/bulleted roles or <= 120 chars without multi-sentence prose)
    if ("|" in single or "•" in single) and len(single) <= 170 and ". " not in single:
        return single, None
    if len(single) <= 105 and ". " not in single:
        return single, None
    return None, single


def _dedupe_tools_used(tools: list[str]) -> list[str]:
    """Deduplicate redundant technology/alias tags while preserving clean display capitalization."""
    best_by_key: dict[str, str] = {}
    order: list[str] = []

    for tool in tools:
        clean = format_skill_display_name(tool)
        if not clean:
            continue
        key = canonical_display_key(clean) or clean.lower()
        canonical = CANONICAL_MERGED_LABELS.get(key)
        existing = best_by_key.get(key)
        if existing is None:
            best_by_key[key] = canonical if (canonical and "." not in clean) else clean
            order.append(key)
        elif existing.lower().endswith("js") and "." not in existing and ".js" in clean.lower():
            best_by_key[key] = clean

    return [best_by_key[key] for key in order]


def _collect_item_links(item: ProfileItem) -> list[ProfileLink]:
    """Extract and deduplicate links present across a ProfileItem's text fields."""
    texts: list[Optional[str]] = [
        item.name,
        item.role,
        item.organization,
        item.description,
        *item.highlights,
    ]
    collected: list[ProfileLink] = []
    seen_keys: set[str] = set()
    default_label = "Project Link" if item.category == "project" else "Link"
    for text in texts:
        for link in extract_links_from_text(text, default_label=default_label):
            key = _canonical_url_key(link.url)
            if key not in seen_keys:
                seen_keys.add(key)
                collected.append(link)
    return collected


def _extract_document_profile_links(documents: list[Document]) -> list[ProfileLink]:
    """Extract GitHub/LinkedIn/GitLab/labeled-portfolio links from user documents."""
    links: list[ProfileLink] = []
    seen_keys: set[str] = set()

    for doc in documents:
        for text in (doc.summary, doc.extracted_text):
            if not text:
                continue
            for link in extract_links_from_text(text, default_label="Website"):
                if not _is_personal_profile_url(link.url):
                    continue
                key = _canonical_url_key(link.url)
                if key not in seen_keys:
                    seen_keys.add(key)
                    links.append(link)
            for match in _LABELED_PORTFOLIO_RE.finditer(text):
                normalized = _normalize_url(match.group(1))
                if not normalized:
                    continue
                key = _canonical_url_key(normalized)
                if key not in seen_keys:
                    seen_keys.add(key)
                    links.append(
                        ProfileLink(
                            label=_classify_link_label(normalized, default_label="Portfolio"),
                            url=normalized,
                            display_text=_format_display_url(normalized),
                        )
                    )
    return links


def _build_record(item: ProfileItem, *, reference_date: date) -> ProfileExportRecord:
    """Convert a domain ProfileItem into a normalized, status-consistent ProfileExportRecord."""
    subtitle_parts: list[str] = []
    if item.organization and item.organization.strip():
        subtitle_parts.append(item.organization.strip())
    if item.role and item.role.strip() and item.role.strip().lower() != item.name.strip().lower():
        subtitle_parts.append(item.role.strip())

    timeframe = format_timeframe(item)
    status_label = derive_record_status(item, reference_date=reference_date)
    if status_label == "Current" and timeframe and "present" in timeframe.lower():
        status_label = None

    raw_highlights = [h.strip() for h in item.highlights if h and h.strip()]
    if item.category == "education":
        highlights = [
            clean_stale_education_highlight(h, item=item, reference_date=reference_date)
            for h in raw_highlights
        ]
    else:
        highlights = raw_highlights

    return ProfileExportRecord(
        title=format_skill_display_name(item.name),
        subtitle=" · ".join(subtitle_parts) if subtitle_parts else None,
        timeframe=timeframe,
        status_label=status_label,
        description=item.description.strip() if item.description and item.description.strip() else None,
        highlights=highlights,
        tools_used=_dedupe_tools_used(list(item.tools_used)),
        links=_collect_item_links(item),
    )


class ProfileExportService:
    """Assembles verified Knowledge Profile data and renders a downloadable PDF."""

    def __init__(
        self,
        profile_service: ProfileService,
        document_repository: DocumentRepository,
        pdf_renderer: ProfilePdfRenderer,
    ) -> None:
        self._profile_service = profile_service
        self._document_repo = document_repository
        self._pdf_renderer = pdf_renderer

    def build_export_document(
        self,
        *,
        user: User,
        generated_at: Optional[datetime] = None,
    ) -> ProfileExportDocument:
        """Assemble non-empty structured Knowledge Profile sections from existing data."""
        user_id = user.id or 1
        profile: LearningProfile = self._profile_service.get_profile(user_id=user_id)
        documents = self._document_repo.list_by_user_id(user_id)

        timestamp = generated_at or datetime.now(timezone.utc)
        ref_date = timestamp.date()
        generated_date = timestamp.strftime("%Y-%m-%d")

        confirmed = list(profile.confirmed_items)
        headline, summary = _split_bio_headline_and_summary(profile.bio)

        # Gather deduplicated header links from bio, documents, and personal profile URLs inside items.
        header_links: list[ProfileLink] = []
        seen_header_keys: set[str] = set()

        def _add_header_link(link: ProfileLink) -> None:
            key = _canonical_url_key(link.url)
            if key not in seen_header_keys:
                seen_header_keys.add(key)
                header_links.append(link)

        for link in extract_links_from_text(profile.bio, default_label="Website"):
            _add_header_link(link)

        for item in confirmed:
            for link in _collect_item_links(item):
                if _is_personal_profile_url(link.url):
                    _add_header_link(link)

        for link in _extract_document_profile_links(documents):
            _add_header_link(link)

        # Deduplicate globally and group all technical & language records cleanly.
        raw_skills = [i for i in confirmed if i.category in _SKILL_CATEGORIES]
        grouped_skills = deduplicate_and_group_skills(raw_skills)

        skills_glance: list[ProfileExportGlanceGroup] = []
        detailed_skill_groups: list[ProfileExportSkillGroup] = []

        for group_name, group_items in grouped_skills.items():
            # Skills at a glance: top strongest entries cleanly formatted for rapid scan
            glance_entries = group_items[:_GLANCE_MAX_PER_GROUP]
            glance_labels = [
                f"{format_skill_display_name(i.name)} ({i.level.capitalize()})"
                if i.level
                else format_skill_display_name(i.name)
                for i in glance_entries
            ]
            skills_glance.append(
                ProfileExportGlanceGroup(
                    category=group_name,
                    skills=glance_labels,
                    additional_count=max(0, len(group_items) - len(glance_entries)),
                )
            )

            # Detailed skills (appendix): complete sorted list for this domain
            entries: list[ProfileExportSkillEntry] = []
            for item in group_items:
                context_parts = [p for p in (item.role, item.duration) if p]
                entries.append(
                    ProfileExportSkillEntry(
                        name=format_skill_display_name(item.name),
                        level=item.level.capitalize() if item.level else None,
                        context=" · ".join(context_parts) if context_parts else None,
                        description=item.description.strip()
                        if item.description and item.description.strip()
                        else None,
                        links=_collect_item_links(item),
                    )
                )
            detailed_skill_groups.append(
                ProfileExportSkillGroup(title=group_name, items=entries)
            )

        projects = [
            _build_record(i, reference_date=ref_date)
            for i in sorted(
                (i for i in confirmed if i.category == "project"),
                key=lambda i: timeline_sort_key(i, reference_date=ref_date),
            )
        ]
        experiences = [
            _build_record(i, reference_date=ref_date)
            for i in sorted(
                (i for i in confirmed if i.category == "experience"),
                key=lambda i: timeline_sort_key(i, reference_date=ref_date),
            )
        ]
        education = [
            _build_record(i, reference_date=ref_date)
            for i in sorted(
                (i for i in confirmed if i.category == "education"),
                key=lambda i: timeline_sort_key(i, reference_date=ref_date),
            )
        ]
        goals = [
            _build_record(i, reference_date=ref_date)
            for i in sorted(
                (i for i in confirmed if i.category == "goal"),
                key=lambda i: timeline_sort_key(i, reference_date=ref_date),
            )
        ]

        return ProfileExportDocument(
            display_name=format_profile_display_name(user.email),
            email=user.email,
            generated_date=generated_date,
            headline=headline,
            summary=summary,
            confirmed_count=len(confirmed),
            category_count=len({i.category for i in confirmed}),
            profile_links=header_links,
            skills_glance=skills_glance,
            projects=projects,
            experiences=experiences,
            education=education,
            goals=goals,
            detailed_skill_groups=detailed_skill_groups,
        )

    def export_pdf(
        self,
        *,
        user: User,
        generated_at: Optional[datetime] = None,
    ) -> tuple[bytes, str]:
        """Generate the Knowledge Profile PDF bytes and download filename for the user."""
        document = self.build_export_document(user=user, generated_at=generated_at)
        pdf_bytes = self._pdf_renderer.render(document)
        filename = build_export_filename(user.email)
        return pdf_bytes, filename
