"""Learning profile application service managing skills, experience, and knowledge extraction."""

from dataclasses import dataclass, field
import json
import re
from typing import Any, Optional

from masar.application.interfaces.repositories.document_repository import (
    DocumentRepository,
)
from masar.application.interfaces.repositories.profile_repository import (
    ProfileRepository,
)
from masar.application.services.ai_service import AIService
from masar.domain.exceptions.base import InvalidIdError
from masar.domain.exceptions.document import DocumentExtractionError
from masar.domain.exceptions.profile import (
    DuplicateProfileItemError,
    ProfileAccessDeniedError,
    ProfileItemNotFoundError,
)
from masar.domain.models.ai import ChatMessage
from masar.domain.models.profile import LearningProfile, ProfileActivity, ProfileItem
from masar.application.services.profile_intelligence import (
    ProfileIntelligenceReport,
    analyze_profile_intelligence,
)

NOISY_EXTRACTION_TERMS = {
    "resume",
    "cv",
    "curriculum vitae",
    "contact",
    "email",
    "phone",
    "mobile",
    "address",
    "linkedin",
    "github",
    "portfolio",
    "summary",
    "profile",
    "objective",
    "bio",
    "about me",
    "references",
    "hobbies",
    "interests",
    "education",
    "experience",
    "projects",
    "skills",
    "languages",
    "technologies",
    "certifications",
    "misc",
    "other",
    "general",
    "none",
    "n/a",
    "na",
    "todo",
    "notes",
    "introduction",
    "overview",
}

SKILL_LIKE_CATEGORIES = {"skill", "technology", "language", "knowledge"}
ALLOWED_CATEGORIES = {
    "skill",
    "technology",
    "language",
    "experience",
    "project",
    "education",
    "knowledge",
    "goal",
}
ALLOWED_LEVELS = {"beginner", "intermediate", "advanced", "expert"}
CANONICAL_SKILL_ALIASES = {
    "csharp": "c#",
    "cpp": "c++",
    "fsharp": "f#",
    "nodejs": "node",
    "reactjs": "react",
    "vuejs": "vue",
    "angularjs": "angular",
}
WEIRD_GIBBERISH_TOKENS = {
    "asdf",
    "asdfgh",
    "qwer",
    "qwerty",
    "zxcv",
    "zxcvbn",
    "foobar",
    "xyzzy",
    "lorem",
    "ipsum",
    "dummy",
    "placeholder",
}
KNOWN_MULTI_DIGIT_TECH = {
    "base64",
    "crc32",
    "http2",
    "log4j",
    "sha256",
    "sha512",
    "win32",
    "x64",
    "x86",
}


@dataclass
class ProfileExtractionConflict:
    """Describes differing details between an extracted item and an existing profile item."""

    name: str
    category: str
    existing_summary: str
    extracted_summary: str
    reason: str


@dataclass
class ProfileExtractionResult:
    """Result of extracting profile items from a document, including filtered/skipped items."""

    extracted_items: list[ProfileItem] = field(default_factory=list)
    skipped_duplicates: list[str] = field(default_factory=list)
    ignored_unknown: list[str] = field(default_factory=list)
    potential_conflicts: list[ProfileExtractionConflict] = field(default_factory=list)


class ProfileService:
    """Service handling personal learning knowledge profile management and AI extraction."""

    def __init__(
        self,
        profile_repository: ProfileRepository,
        ai_service: Optional[AIService] = None,
        document_repository: Optional[DocumentRepository] = None,
    ) -> None:
        self._repo = profile_repository
        self._ai = ai_service
        self._document_repo = document_repository

    @staticmethod
    def _canonical_key(name: str) -> str:
        """Normalize a skill/item name to detect case/punctuation/spacing/alias duplicates."""
        key = re.sub(r"[\s._-]+", "", name.strip().lower())
        return CANONICAL_SKILL_ALIASES.get(key, key)

    @classmethod
    def _categories_conflict(cls, cat_a: str, cat_b: str) -> bool:
        """Two items conflict if they share a category or both represent technical skills."""
        a = cat_a.strip().lower()
        b = cat_b.strip().lower()
        if a == b:
            return True
        return a in SKILL_LIKE_CATEGORIES and b in SKILL_LIKE_CATEGORIES

    def _find_duplicate_item(
        self,
        user_id: int,
        name: str,
        category: str,
        exclude_item_id: Optional[int] = None,
    ) -> Optional[ProfileItem]:
        """Check whether an equivalent item already exists in the user's profile."""
        target_key = self._canonical_key(name)
        if not target_key:
            return None
        profile = self._repo.get_profile(user_id)
        for existing in profile.items:
            if exclude_item_id is not None and existing.id == exclude_item_id:
                continue
            if (
                self._canonical_key(existing.name) == target_key
                and self._categories_conflict(existing.category, category)
            ):
                return existing
        return None

    def _record_activity(
        self,
        *,
        user_id: int,
        event_type: str,
        description: str,
        category: Optional[str] = None,
        item_id: Optional[int] = None,
        document_id: Optional[int] = None,
    ) -> None:
        """Persist a meaningful user-facing profile activity entry."""
        activity = ProfileActivity(
            user_id=user_id,
            event_type=event_type,
            description=description,
            category=category,
            item_id=item_id,
            document_id=document_id,
        )
        self._repo.record_activity(activity)

    def get_profile(self, user_id: int) -> LearningProfile:
        """Retrieve complete learning profile for a user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        return self._repo.get_profile(user_id)

    def get_intelligence(self, user_id: int) -> ProfileIntelligenceReport:
        """Analyze profile completeness, maintenance checks, timeline stats, and activity."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        profile = self._repo.get_profile(user_id)
        docs = self._document_repo.list_by_user_id(user_id) if self._document_repo else []
        activities = self._repo.list_activities(user_id, limit=50)
        return analyze_profile_intelligence(profile, docs, activities)

    def add_item(
        self,
        user_id: int,
        name: str,
        category: str,
        level: Optional[str] = None,
        description: Optional[str] = None,
        duration: Optional[str] = None,
        tools_used: Optional[list[str]] = None,
        organization: Optional[str] = None,
        role: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        is_current: bool = False,
        highlights: Optional[list[str]] = None,
        status: Optional[str] = None,
        is_confirmed: bool = True,
        source_type: str = "manual",
        source_id: Optional[int] = None,
    ) -> ProfileItem:
        """Add a new profile item, preventing duplicate skills/items."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")

        item = ProfileItem(
            user_id=user_id,
            name=name,
            category=category,
            level=level,
            description=description,
            duration=duration,
            tools_used=tools_used or [],
            organization=organization,
            role=role,
            start_date=start_date,
            end_date=end_date,
            is_current=is_current,
            highlights=highlights or [],
            status=status,
            is_confirmed=is_confirmed,
            source_type=source_type,
            source_id=source_id,
        )

        duplicate = self._find_duplicate_item(user_id, item.name, item.category)
        if duplicate is not None:
            raise DuplicateProfileItemError(
                f"'{item.name}' already exists in your Knowledge Profile ({duplicate.category})."
            )

        saved = self._repo.add_item(item)
        if saved.is_confirmed or saved.source_type == "manual":
            self._record_activity(
                user_id=user_id,
                event_type="item_added",
                description=f"Added {saved.category} '{saved.name}' to profile",
                category=saved.category,
                item_id=saved.id,
                document_id=saved.source_id if saved.source_type == "document" else None,
            )
        return saved

    def confirm_item(self, user_id: int, item_id: int) -> ProfileItem:
        """Confirm an AI-inferred profile item, verifying user ownership."""
        if user_id <= 0 or item_id <= 0:
            raise InvalidIdError("User ID and Item ID must be positive integers.")

        item = self._repo.get_item(item_id)
        if item is None:
            raise ProfileItemNotFoundError(f"Profile item #{item_id} was not found.")

        if item.user_id != user_id:
            raise ProfileAccessDeniedError("Cannot confirm a profile item belonging to another user.")

        was_confirmed = item.is_confirmed
        item.confirm()
        confirmed = self._repo.update_item(item)
        if not was_confirmed:
            self._record_activity(
                user_id=user_id,
                event_type="item_confirmed",
                description=f"Confirmed extracted {confirmed.category} '{confirmed.name}'",
                category=confirmed.category,
                item_id=confirmed.id,
                document_id=confirmed.source_id if confirmed.source_type == "document" else None,
            )
        return confirmed

    def update_item(
        self,
        user_id: int,
        item_id: int,
        name: Optional[str] = None,
        category: Optional[str] = None,
        level: Optional[str] = None,
        description: Optional[str] = None,
        duration: Optional[str] = None,
        tools_used: Optional[list[str]] = None,
        organization: Optional[str] = None,
        role: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        is_current: Optional[bool] = None,
        highlights: Optional[list[str]] = None,
        status: Optional[str] = None,
        is_confirmed: Optional[bool] = None,
    ) -> ProfileItem:
        """Update an existing profile item, verifying ownership and uniqueness."""
        if user_id <= 0 or item_id <= 0:
            raise InvalidIdError("User ID and Item ID must be positive integers.")

        item = self._repo.get_item(item_id)
        if item is None:
            raise ProfileItemNotFoundError(f"Profile item #{item_id} was not found.")

        if item.user_id != user_id:
            raise ProfileAccessDeniedError("Cannot modify a profile item belonging to another user.")

        target_name = name if name is not None else item.name
        target_cat = category if category is not None else item.category
        duplicate = self._find_duplicate_item(
            user_id, target_name, target_cat, exclude_item_id=item_id
        )
        if duplicate is not None:
            raise DuplicateProfileItemError(
                f"'{target_name.strip()}' already exists in your Knowledge Profile ({duplicate.category})."
            )

        prev_snapshot = (
            item.name,
            item.category,
            item.level,
            item.description,
            item.duration,
            tuple(item.tools_used),
            item.organization,
            item.role,
            item.start_date,
            item.end_date,
            item.is_current,
            tuple(item.highlights),
            item.status,
            item.is_confirmed,
        )
        prev_status = item.status
        prev_level = item.level
        prev_current = item.is_current

        item.update(
            name=name,
            category=category,
            level=level,
            description=description,
            duration=duration,
            tools_used=tools_used,
            organization=organization,
            role=role,
            start_date=start_date,
            end_date=end_date,
            is_current=is_current,
            highlights=highlights,
            status=status,
            is_confirmed=is_confirmed,
        )
        saved = self._repo.update_item(item)
        new_snapshot = (
            saved.name,
            saved.category,
            saved.level,
            saved.description,
            saved.duration,
            tuple(saved.tools_used),
            saved.organization,
            saved.role,
            saved.start_date,
            saved.end_date,
            saved.is_current,
            tuple(saved.highlights),
            saved.status,
            saved.is_confirmed,
        )
        if saved.is_confirmed and new_snapshot != prev_snapshot:
            change_notes: list[str] = []
            if saved.status != prev_status and saved.status:
                change_notes.append(f"status -> {saved.status}")
            if saved.level != prev_level and saved.level:
                change_notes.append(f"level -> {saved.level}")
            if saved.is_current != prev_current:
                change_notes.append("current" if saved.is_current else "historical")
            suffix = f" ({', '.join(change_notes)})" if change_notes else ""
            self._record_activity(
                user_id=user_id,
                event_type="item_updated",
                description=f"Updated {saved.category} '{saved.name}'{suffix}",
                category=saved.category,
                item_id=saved.id,
            )
        return saved

    def delete_item(self, user_id: int, item_id: int) -> bool:
        """Delete a profile item, verifying user ownership."""
        if user_id <= 0 or item_id <= 0:
            raise InvalidIdError("User ID and Item ID must be a positive integer.")

        item = self._repo.get_item(item_id)
        if item is None:
            raise ProfileItemNotFoundError(f"Profile item #{item_id} was not found.")

        if item.user_id != user_id:
            raise ProfileAccessDeniedError("Cannot delete a profile item belonging to another user.")

        deleted = self._repo.delete_item(item_id)
        if deleted and item.is_confirmed:
            self._record_activity(
                user_id=user_id,
                event_type="item_removed",
                description=f"Removed {item.category} '{item.name}' from profile",
                category=item.category,
            )
        return deleted

    def update_bio(self, user_id: int, bio: str) -> None:
        """Update the user's high-level bio."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        clean_bio = bio.strip()
        existing = self._repo.get_profile(user_id)
        self._repo.update_bio(user_id, clean_bio)
        if clean_bio != (existing.bio or "").strip():
            self._record_activity(
                user_id=user_id,
                event_type="bio_updated",
                description=(
                    "Updated professional summary"
                    if clean_bio
                    else "Cleared professional summary"
                ),
            )

    def extract_from_document(self, user_id: int, document_id: int) -> list[ProfileItem]:
        """Extract specific, high-signal profile items (backward-compatible list return)."""
        return self.extract_from_document_with_report(
            user_id=user_id, document_id=document_id
        ).extracted_items

    @staticmethod
    def _summarize_item_details(
        *,
        level: Optional[str] = None,
        organization: Optional[str] = None,
        role: Optional[str] = None,
        duration: Optional[str] = None,
        is_current: bool = False,
        description: Optional[str] = None,
    ) -> str:
        parts: list[str] = []
        if role:
            parts.append(role)
        if organization:
            parts.append(f"@ {organization}")
        if level:
            parts.append(f"level: {level}")
        if is_current:
            parts.append("current")
        if duration:
            parts.append(duration)
        if description:
            parts.append(description[:140])
        return " | ".join(parts) if parts else "Basic entry without extra metadata"

    @classmethod
    def _detect_extraction_conflict(
        cls,
        existing: ProfileItem,
        *,
        extracted_name: str,
        extracted_category: str,
        extracted_level: Optional[str],
        extracted_org: Optional[str],
        extracted_role: Optional[str],
        extracted_is_current: bool,
        extracted_desc: Optional[str],
        extracted_duration: Optional[str],
    ) -> Optional[ProfileExtractionConflict]:
        """Detect meaningful differences between an extracted item and an existing profile item."""
        reasons: list[str] = []
        if (
            extracted_level
            and existing.level
            and extracted_level != existing.level
        ):
            reasons.append(
                f"Proficiency differs (profile: '{existing.level}', document: '{extracted_level}')"
            )
        if (
            extracted_org
            and existing.organization
            and extracted_org.lower() != existing.organization.lower()
        ):
            reasons.append(
                f"Organization differs (profile: '{existing.organization}', document: '{extracted_org}')"
            )
        if (
            extracted_role
            and existing.role
            and extracted_role.lower() != existing.role.lower()
        ):
            reasons.append(
                f"Role differs (profile: '{existing.role}', document: '{extracted_role}')"
            )
        if (
            existing.category in {"experience", "project", "education", "goal"}
            and extracted_is_current != existing.is_current
        ):
            reasons.append(
                "Current status differs between your profile and this document"
            )
        if not reasons:
            return None

        return ProfileExtractionConflict(
            name=extracted_name,
            category=extracted_category,
            existing_summary=cls._summarize_item_details(
                level=existing.level,
                organization=existing.organization,
                role=existing.role,
                duration=existing.duration,
                is_current=existing.is_current,
                description=existing.description,
            ),
            extracted_summary=cls._summarize_item_details(
                level=extracted_level,
                organization=extracted_org,
                role=extracted_role,
                duration=extracted_duration,
                is_current=extracted_is_current,
                description=extracted_desc,
            ),
            reason="; ".join(reasons),
        )

    def extract_from_document_with_report(
        self, user_id: int, document_id: int
    ) -> ProfileExtractionResult:
        """Extract specific profile items from a document, skipping duplicates and reporting unknown skills.

        Important: Extracted items are created with is_confirmed=False so the user can review them.
        """
        if user_id <= 0 or document_id <= 0:
            raise InvalidIdError("User ID and Document ID must be positive integers.")

        if self._document_repo is None:
            raise RuntimeError("DocumentRepository is required for document profile extraction.")

        doc = self._document_repo.get_by_id(document_id)
        if doc is None or doc.user_id != user_id:
            raise ProfileAccessDeniedError("Document not found or access denied.")

        if self._ai is None:
            raise RuntimeError("AIService is required for profile extraction.")

        clean_text = (doc.extracted_text or "").strip()
        if not clean_text or clean_text.startswith(
            "[Note: This PDF appears to be scanned"
        ):
            err_msg = (
                "No readable text was found in this document. "
                "Upload a text-based PDF, Markdown, or plain text file."
            )
            doc.mark_extraction_failed(err_msg)
            self._document_repo.update(doc)
            self._record_activity(
                user_id=user_id,
                event_type="document_extraction_failed",
                description=f"Extraction failed for '{doc.filename}': {err_msg}",
                document_id=document_id,
            )
            raise DocumentExtractionError(err_msg)

        existing_profile = self.get_profile(user_id)
        existing_entries = [
            (self._canonical_key(i.name), i.category, i)
            for i in existing_profile.items
        ]
        existing_summary = (
            ", ".join(sorted({i.name for i in existing_profile.items}))
            if existing_profile.items
            else "None yet"
        )

        content_excerpt = clean_text[:12000]
        if len(clean_text) > 12000:
            content_excerpt += "\n\n[Document truncated at 12,000 characters]"

        prompt = (
            f"Analyze the following document ('{doc.filename}') and extract genuine professional "
            "profile items across ALL applicable categories: skill, technology, language, experience, "
            "project, education, knowledge, goal.\n\n"
            f"Already in user's profile: {existing_summary}\n\n"
            "STRICT EXTRACTION & CONTEXT RULES:\n"
            "1. Extract skills, technologies, programming/spoken languages, work experience & responsibilities, "
            "projects & contributions, education & certifications, learning goals/interests, and domain knowledge.\n"
            "2. Preserve meaningful descriptions and context rather than isolated bare keywords: "
            "for skills/technologies/languages include brief context in 'description' or 'role' when stated "
            "(e.g. 'Production REST APIs and async workers') and infer 'level' (beginner/intermediate/advanced/expert) carefully.\n"
            "3. For 'experience', 'project', or 'education', populate 'organization' (company/institution/issuer), "
            "'role' (job title, contribution role, or degree/certification), 'start_date', 'end_date', "
            "'is_current' (boolean), 'status' ('active'|'in_progress'|'completed'|'paused'), "
            "'description' (narrative summary), 'duration', 'highlights' (3-5 concrete responsibilities, achievements, or contributions), "
            "and 'tools_used' (technologies/skills applied).\n"
            "4. If an item matches something already in the profile, omit identical duplicates unless this document "
            "adds meaningfully different details or status.\n"
            "5. IGNORE boilerplate, contact details, addresses, section headers, or generic filler words.\n"
            "6. If the document mentions fake/gibberish/unrecognized skill tokens, do NOT put them in 'items'; "
            "list them in 'ignored_unknown'.\n\n"
            f"Content:\n{content_excerpt}\n\n"
            "Respond ONLY with a valid JSON object matching this schema:\n"
            "{\n"
            '  "items": [\n'
            '    {"name": "Python", "category": "language", "level": "advanced", "description": "Primary backend language for REST services and data pipelines."},\n'
            '    {\n'
            '      "name": "E-Commerce API",\n'
            '      "category": "project",\n'
            '      "level": "intermediate",\n'
            '      "role": "Backend Architect",\n'
            '      "status": "completed",\n'
            '      "description": "Built REST backend with auth and checkout.",\n'
            '      "duration": "3 weeks",\n'
            '      "highlights": ["Implemented idempotent Stripe checkout", "Reduced p95 latency by 35%"],\n'
            '      "tools_used": ["Python", "FastAPI", "PostgreSQL"]\n'
            "    }\n"
            "  ],\n"
            '  "ignored_unknown": ["WeirdFakeTech123"]\n'
            "}\n"
            "Allowed categories: skill, technology, language, experience, project, education, knowledge, goal.\n"
            "Allowed levels: beginner, intermediate, advanced, expert (or null)."
        )

        try:
            response = self._ai.chat(
                messages=[
                    ChatMessage(
                        role="system",
                        content=(
                            "You are a precise technical profile extractor for Masar. Extract verified skills, "
                            "rich experience, projects, education/certifications, languages, and goals with meaningful context. "
                            "Report unknown/weird skill tokens in 'ignored_unknown'. Return strictly valid JSON."
                        ),
                    ),
                    ChatMessage(role="user", content=prompt),
                ]
            )
            raw_items, raw_ignored, parsed_ok = self._parse_extraction_payload_with_status(
                response.content
            )
            if not parsed_ok:
                raise DocumentExtractionError(
                    "AI returned an unreadable response while extracting profile data. Please retry."
                )
        except Exception as exc:
            doc.mark_extraction_failed(str(exc))
            self._document_repo.update(doc)
            self._record_activity(
                user_id=user_id,
                event_type="document_extraction_failed",
                description=f"Extraction failed for '{doc.filename}': {str(exc)[:180]}",
                document_id=document_id,
            )
            raise

        saved_items: list[ProfileItem] = []
        skipped_duplicates: list[str] = []
        ignored_unknown: list[str] = []
        potential_conflicts: list[ProfileExtractionConflict] = []
        seen_ignored: set[str] = set()

        for unk in raw_ignored:
            clean_unk = unk.strip()
            if clean_unk and clean_unk.lower() not in seen_ignored:
                seen_ignored.add(clean_unk.lower())
                ignored_unknown.append(clean_unk)

        for raw in raw_items:
            name = str(raw.get("name", "")).strip()
            cat = str(raw.get("category", "skill")).strip().lower()
            if cat not in ALLOWED_CATEGORIES:
                cat = "skill"

            if not name:
                continue

            item_class = self._classify_extracted_item(name, cat)
            if item_class == "boilerplate":
                continue
            if item_class == "weird":
                if name.lower() not in seen_ignored:
                    seen_ignored.add(name.lower())
                    ignored_unknown.append(name)
                continue

            lvl = raw.get("level")
            if lvl is not None:
                lvl = str(lvl).strip().lower()
                if lvl not in ALLOWED_LEVELS:
                    lvl = None

            raw_desc = raw.get("description")
            desc = str(raw_desc).strip()[:1000] if raw_desc else None
            if desc == "":
                desc = None

            raw_dur = raw.get("duration")
            duration = str(raw_dur).strip()[:100] if raw_dur else None
            if duration == "":
                duration = None

            raw_tools = raw.get("tools_used")
            tools_used: list[str] = []
            if isinstance(raw_tools, list):
                tools_used = [str(t).strip() for t in raw_tools if str(t).strip()]

            raw_highlights = raw.get("highlights")
            highlights: list[str] = []
            if isinstance(raw_highlights, list):
                highlights = [str(h).strip() for h in raw_highlights if str(h).strip()]

            def _opt_str(key: str, limit: int) -> Optional[str]:
                val = raw.get(key)
                if val is None:
                    return None
                cleaned = str(val).strip()[:limit]
                return cleaned or None

            ext_org = _opt_str("organization", 200)
            ext_role = _opt_str("role", 200)
            ext_start = _opt_str("start_date", 60)
            ext_end = _opt_str("end_date", 60)
            ext_is_current = bool(raw.get("is_current", False))

            raw_status = _opt_str("status", 40)
            norm_status = (
                raw_status.lower()
                if raw_status
                and raw_status.lower() in {"active", "in_progress", "completed", "paused"}
                else None
            )

            canon = self._canonical_key(name)
            matching_existing = next(
                (
                    ex_item
                    for ex_key, ex_cat, ex_item in existing_entries
                    if canon == ex_key and self._categories_conflict(cat, ex_cat)
                ),
                None,
            )
            if matching_existing is not None:
                conflict = self._detect_extraction_conflict(
                    matching_existing,
                    extracted_name=name,
                    extracted_category=cat,
                    extracted_level=lvl,
                    extracted_org=ext_org,
                    extracted_role=ext_role,
                    extracted_is_current=ext_is_current,
                    extracted_desc=desc,
                    extracted_duration=duration,
                )
                if conflict is not None:
                    potential_conflicts.append(conflict)
                if name not in skipped_duplicates:
                    skipped_duplicates.append(name)
                continue

            item = ProfileItem(
                user_id=user_id,
                name=name,
                category=cat,
                level=lvl,
                description=desc,
                duration=duration,
                tools_used=tools_used,
                organization=ext_org,
                role=ext_role,
                start_date=ext_start,
                end_date=ext_end,
                is_current=ext_is_current,
                highlights=highlights,
                status=norm_status,
                is_confirmed=False,  # Unconfirmed until user approves
                source_type="document",
                source_id=document_id,
            )
            saved = self._repo.add_item(item)
            saved_items.append(saved)
            existing_entries.append((canon, cat, saved))

        doc.mark_extraction_succeeded(len(saved_items))
        self._document_repo.update(doc)
        self._record_activity(
            user_id=user_id,
            event_type="document_extracted",
            description=(
                f"Extracted {len(saved_items)} profile "
                f"{('item' if len(saved_items) == 1 else 'items')} from '{doc.filename}'"
                + (
                    f" ({len(skipped_duplicates)} already in profile)"
                    if skipped_duplicates
                    else ""
                )
            ),
            document_id=document_id,
        )

        return ProfileExtractionResult(
            extracted_items=saved_items,
            skipped_duplicates=skipped_duplicates,
            ignored_unknown=ignored_unknown,
            potential_conflicts=potential_conflicts,
        )

    @staticmethod
    def _classify_extracted_item(name: str, category: str) -> str:
        """Classify extracted token as 'valid', 'boilerplate', or 'weird'."""
        clean = name.strip()
        if not clean or len(clean) > 120:
            return "boilerplate"
        lower = clean.lower()
        if lower in NOISY_EXTRACTION_TERMS:
            return "boilerplate"
        if lower.isdigit():
            return "boilerplate"
        if not re.search(r"[a-zA-Z0-9]", clean):
            return "weird"
        if len(clean) == 1 and lower not in {"c", "r"}:
            return "weird"
        # Detect obvious gibberish/keyboard-smash, synthetic placeholders, or weird tokens in skill categories
        if category in SKILL_LIKE_CATEGORIES:
            # Sentence fragments disguised as skills
            if len(clean.split()) > 5:
                return "boilerplate"
            canon_alpha = re.sub(r"[^a-z0-9]", "", lower)
            if canon_alpha in WEIRD_GIBBERISH_TOKENS:
                return "weird"
            # 4+ identical consecutive characters (e.g., "aaaa", "xxxx") or symbol soup
            if re.search(r"(.)\1{3,}", lower):
                return "weird"
            if re.search(r"[!@#$%^&*=~`|\\<>?]{2,}", clean):
                return "weird"
            # Trailing 2+ digits on non-standard tech names (e.g., "FakeSkill99", "Test123")
            if re.match(r"^[a-z]{3,}\d{2,}$", canon_alpha) and canon_alpha not in KNOWN_MULTI_DIGIT_TECH:
                if not re.match(r"^(?:es|ecma)20\d{2}$", canon_alpha):
                    return "weird"
            # Long consonant-only token (>= 7 letters with zero vowels)
            letters_only = re.sub(r"[^a-zA-Z]", "", clean)
            if len(letters_only) >= 7 and not re.search(r"[aeiouyAEIOUY]", letters_only):
                return "weird"
        return "valid"

    @classmethod
    def _parse_extraction_payload(cls, text: str) -> tuple[list[dict[str, Any]], list[str]]:
        """Safely extract items and ignored_unknown lists from LLM response."""
        items, unknown, _ = cls._parse_extraction_payload_with_status(text)
        return items, unknown

    @staticmethod
    def _parse_extraction_payload_with_status(
        text: str,
    ) -> tuple[list[dict[str, Any]], list[str], bool]:
        """Parse JSON extraction output and indicate whether the payload was valid JSON."""
        json_match = re.search(r"\{.*\}", text, re.DOTALL)
        if json_match:
            try:
                data = json.loads(json_match.group(0))
                if not isinstance(data, dict):
                    return [], [], False
                raw_items = data.get("items", [])
                items = (
                    [i for i in raw_items if isinstance(i, dict)]
                    if isinstance(raw_items, list)
                    else []
                )
                raw_unknown = data.get("ignored_unknown", [])
                unknown: list[str] = []
                if isinstance(raw_unknown, list):
                    for entry in raw_unknown:
                        if isinstance(entry, str) and entry.strip():
                            unknown.append(entry.strip())
                        elif isinstance(entry, dict) and entry.get("name"):
                            unknown.append(str(entry["name"]).strip())
                return items, unknown, True
            except json.JSONDecodeError:
                pass
        return [], [], False
