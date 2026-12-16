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
from masar.domain.exceptions.profile import (
    DuplicateProfileItemError,
    ProfileAccessDeniedError,
    ProfileItemNotFoundError,
)
from masar.domain.models.ai import ChatMessage
from masar.domain.models.profile import LearningProfile, ProfileItem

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
class ProfileExtractionResult:
    """Result of extracting profile items from a document, including filtered/skipped items."""

    extracted_items: list[ProfileItem] = field(default_factory=list)
    skipped_duplicates: list[str] = field(default_factory=list)
    ignored_unknown: list[str] = field(default_factory=list)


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

    def get_profile(self, user_id: int) -> LearningProfile:
        """Retrieve complete learning profile for a user."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        return self._repo.get_profile(user_id)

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

        return self._repo.add_item(item)

    def confirm_item(self, user_id: int, item_id: int) -> ProfileItem:
        """Confirm an AI-inferred profile item, verifying user ownership."""
        if user_id <= 0 or item_id <= 0:
            raise InvalidIdError("User ID and Item ID must be positive integers.")

        item = self._repo.get_item(item_id)
        if item is None:
            raise ProfileItemNotFoundError(f"Profile item #{item_id} was not found.")

        if item.user_id != user_id:
            raise ProfileAccessDeniedError("Cannot confirm a profile item belonging to another user.")

        item.confirm()
        return self._repo.update_item(item)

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
        return self._repo.update_item(item)

    def delete_item(self, user_id: int, item_id: int) -> bool:
        """Delete a profile item, verifying user ownership."""
        if user_id <= 0 or item_id <= 0:
            raise InvalidIdError("User ID and Item ID must be a positive integer.")

        item = self._repo.get_item(item_id)
        if item is None:
            raise ProfileItemNotFoundError(f"Profile item #{item_id} was not found.")

        if item.user_id != user_id:
            raise ProfileAccessDeniedError("Cannot delete a profile item belonging to another user.")

        return self._repo.delete_item(item_id)

    def update_bio(self, user_id: int, bio: str) -> None:
        """Update the user's high-level bio."""
        if user_id <= 0:
            raise InvalidIdError("User ID must be a positive integer.")
        self._repo.update_bio(user_id, bio.strip())

    def extract_from_document(self, user_id: int, document_id: int) -> list[ProfileItem]:
        """Extract specific, high-signal profile items (backward-compatible list return)."""
        return self.extract_from_document_with_report(
            user_id=user_id, document_id=document_id
        ).extracted_items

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

        existing_profile = self.get_profile(user_id)
        existing_entries = [
            (self._canonical_key(i.name), i.category, i.name)
            for i in existing_profile.items
        ]
        existing_summary = (
            ", ".join(sorted({i.name for i in existing_profile.items}))
            if existing_profile.items
            else "None yet"
        )

        prompt = (
            f"Analyze the following document ('{doc.filename}') and extract ONLY genuine, real-world technical "
            "profile items across these categories: skill, technology, language, experience, project, education, knowledge, goal.\n\n"
            f"Already in user's profile (DO NOT repeat these): {existing_summary}\n\n"
            "STRICT EXTRACTION & VALIDATION RULES:\n"
            "1. Do NOT copy skills that already exist in the user's profile above.\n"
            "2. IGNORE boilerplate, contact info, generic soft traits, dates alone, section titles, or minor fragments.\n"
            "3. If the document mentions any unrecognized, gibberish, made-up, or weird non-existent skill name, "
            "do NOT include it in 'items'; list its exact name under 'ignored_unknown' so the user can be informed.\n"
            "4. For 'experience', 'project', or 'education', include 'organization' (company/institution), 'role' (job role or degree/cert), "
            "'start_date', 'end_date', 'is_current' (bool), 'description' (short summary), 'duration', 'highlights' (key bulleted achievements), "
            "and 'tools_used' (list of technologies applied).\n\n"
            f"Content:\n{doc.extracted_text[:6000]}\n\n"
            "Respond ONLY with a valid JSON object matching this schema:\n"
            "{\n"
            '  "items": [\n'
            '    {"name": "Python", "category": "language", "level": "advanced"},\n'
            '    {\n'
            '      "name": "E-Commerce API",\n'
            '      "category": "project",\n'
            '      "level": "intermediate",\n'
            '      "role": "Backend Architect",\n'
            '      "description": "Built REST backend with auth and checkout.",\n'
            '      "duration": "3 weeks",\n'
            '      "highlights": ["Implemented idempotent Stripe checkout"],\n'
            '      "tools_used": ["Python", "FastAPI", "PostgreSQL"]\n'
            "    }\n"
            "  ],\n"
            '  "ignored_unknown": ["WeirdFakeTech123"]\n'
            "}\n"
            "Allowed categories: skill, technology, language, experience, project, education, knowledge, goal.\n"
            "Allowed levels: beginner, intermediate, advanced, expert (or null)."
        )

        response = self._ai.chat(
            messages=[
                ChatMessage(
                    role="system",
                    content=(
                        "You are a precise technical profile extractor. Only extract verified, real technical skills, "
                        "projects (with duration and tools), experience, and goals. Never duplicate existing skills, "
                        "and report unknown/weird skill names in 'ignored_unknown'. Return strictly valid JSON."
                    ),
                ),
                ChatMessage(role="user", content=prompt),
            ]
        )

        raw_items, raw_ignored = self._parse_extraction_payload(response.content)
        saved_items: list[ProfileItem] = []
        skipped_duplicates: list[str] = []
        ignored_unknown: list[str] = []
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

            status = self._classify_extracted_item(name, cat)
            if status == "boilerplate":
                continue
            if status == "weird":
                if name.lower() not in seen_ignored:
                    seen_ignored.add(name.lower())
                    ignored_unknown.append(name)
                continue

            canon = self._canonical_key(name)
            is_dup = any(
                canon == ex_key and self._categories_conflict(cat, ex_cat)
                for ex_key, ex_cat, _ in existing_entries
            )
            if is_dup:
                if name not in skipped_duplicates:
                    skipped_duplicates.append(name)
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

            raw_status = _opt_str("status", 40)
            norm_status = (
                raw_status.lower()
                if raw_status and raw_status.lower() in {"active", "in_progress", "completed", "paused"}
                else None
            )

            item = ProfileItem(
                user_id=user_id,
                name=name,
                category=cat,
                level=lvl,
                description=desc,
                duration=duration,
                tools_used=tools_used,
                organization=_opt_str("organization", 200),
                role=_opt_str("role", 200),
                start_date=_opt_str("start_date", 60),
                end_date=_opt_str("end_date", 60),
                is_current=bool(raw.get("is_current", False)),
                highlights=highlights,
                status=norm_status,
                is_confirmed=False,  # Unconfirmed until user approves
                source_type="document",
                source_id=document_id,
            )
            saved = self._repo.add_item(item)
            saved_items.append(saved)
            existing_entries.append((canon, cat, name))

        return ProfileExtractionResult(
            extracted_items=saved_items,
            skipped_duplicates=skipped_duplicates,
            ignored_unknown=ignored_unknown,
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

    @staticmethod
    def _parse_extraction_payload(text: str) -> tuple[list[dict[str, Any]], list[str]]:
        """Safely extract items and ignored_unknown lists from LLM response."""
        json_match = re.search(r"\{.*\}", text, re.DOTALL)
        if json_match:
            try:
                data = json.loads(json_match.group(0))
                raw_items = data.get("items", [])
                items = [i for i in raw_items if isinstance(i, dict)] if isinstance(raw_items, list) else []
                raw_unknown = data.get("ignored_unknown", [])
                unknown: list[str] = []
                if isinstance(raw_unknown, list):
                    for entry in raw_unknown:
                        if isinstance(entry, str) and entry.strip():
                            unknown.append(entry.strip())
                        elif isinstance(entry, dict) and entry.get("name"):
                            unknown.append(str(entry["name"]).strip())
                return items, unknown
            except json.JSONDecodeError:
                pass
        return [], []
