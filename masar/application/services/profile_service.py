"""Learning profile application service managing skills, experience, and knowledge extraction."""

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

ALLOWED_CATEGORIES = {
    "skill",
    "technology",
    "language",
    "experience",
    "project",
    "knowledge",
    "goal",
}
ALLOWED_LEVELS = {"beginner", "intermediate", "advanced", "expert"}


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
        is_confirmed: bool = True,
        source_type: str = "manual",
        source_id: Optional[int] = None,
    ) -> ProfileItem:
        """Add a new profile item."""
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
            is_confirmed=is_confirmed,
            source_type=source_type,
            source_id=source_id,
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
        is_confirmed: Optional[bool] = None,
    ) -> ProfileItem:
        """Update an existing profile item, verifying user ownership."""
        if user_id <= 0 or item_id <= 0:
            raise InvalidIdError("User ID and Item ID must be positive integers.")

        item = self._repo.get_item(item_id)
        if item is None:
            raise ProfileItemNotFoundError(f"Profile item #{item_id} was not found.")

        if item.user_id != user_id:
            raise ProfileAccessDeniedError("Cannot modify a profile item belonging to another user.")

        item.update(
            name=name,
            category=category,
            level=level,
            description=description,
            duration=duration,
            tools_used=tools_used,
            is_confirmed=is_confirmed,
        )
        return self._repo.update_item(item)

    def delete_item(self, user_id: int, item_id: int) -> bool:
        """Delete a profile item, verifying user ownership."""
        if user_id <= 0 or item_id <= 0:
            raise InvalidIdError("User ID and Item ID must be positive integers.")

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
        """Extract specific, high-signal profile items (including structured projects) from a document.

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

        prompt = (
            f"Analyze the following document ('{doc.filename}') and extract ONLY genuine, concrete technical "
            "profile items across these categories: skill, technology, language, experience, project, knowledge, goal.\n\n"
            "STRICT FILTERING RULES:\n"
            "1. IGNORE boilerplate, contact info, generic soft traits, dates alone, section titles, or minor/uncategorized details.\n"
            "2. Do NOT split trivial or irrelevant phrases into separate skills.\n"
            "3. For any 'project' or 'experience', include 'description' (short summary), 'duration' (time spent if mentioned), "
            "and 'tools_used' (list of technologies/tools applied in that project).\n\n"
            f"Content:\n{doc.extracted_text[:6000]}\n\n"
            "Respond ONLY with a valid JSON object matching this schema:\n"
            "{\n"
            '  "items": [\n'
            '    {"name": "Python", "category": "language", "level": "advanced"},\n'
            '    {"name": "FastAPI", "category": "technology", "level": "intermediate"},\n'
            '    {\n'
            '      "name": "E-Commerce API",\n'
            '      "category": "project",\n'
            '      "level": "intermediate",\n'
            '      "description": "Built REST backend with auth and checkout.",\n'
            '      "duration": "3 weeks",\n'
            '      "tools_used": ["Python", "FastAPI", "PostgreSQL"]\n'
            "    }\n"
            "  ]\n"
            "}\n"
            "Allowed categories: skill, technology, language, experience, project, knowledge, goal.\n"
            "Allowed levels: beginner, intermediate, advanced, expert (or null)."
        )

        response = self._ai.chat(
            messages=[
                ChatMessage(
                    role="system",
                    content=(
                        "You are a precise technical profile extractor. Only extract specific, high-signal "
                        "technical skills, projects (with duration and tools), experience, and goals. Omit filler, "
                        "boilerplate, and ungrouped noise. Return strictly valid JSON."
                    ),
                ),
                ChatMessage(role="user", content=prompt),
            ]
        )

        raw_items = self._parse_json_items(response.content)
        saved_items: list[ProfileItem] = []

        existing_profile = self.get_profile(user_id)
        existing_names = {i.name.lower().strip() for i in existing_profile.items}

        for raw in raw_items:
            name = str(raw.get("name", "")).strip()
            cat = str(raw.get("category", "skill")).strip().lower()
            if cat not in ALLOWED_CATEGORIES:
                cat = "skill"

            if not self._is_meaningful_extracted_item(name, cat):
                continue

            if name.lower() in existing_names:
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

            item = ProfileItem(
                user_id=user_id,
                name=name,
                category=cat,
                level=lvl,
                description=desc,
                duration=duration,
                tools_used=tools_used,
                is_confirmed=False,  # Unconfirmed until user approves
                source_type="document",
                source_id=document_id,
            )
            saved = self._repo.add_item(item)
            saved_items.append(saved)
            existing_names.add(name.lower())

        return saved_items

    @staticmethod
    def _is_meaningful_extracted_item(name: str, category: str) -> bool:
        """Filter out generic headers, boilerplate labels, and vague noise from extracted items."""
        clean = name.strip()
        if not clean or len(clean) > 120:
            return False
        lower = clean.lower()
        if lower in NOISY_EXTRACTION_TERMS:
            return False
        if lower.isdigit():
            return False
        # Require at least one alphanumeric character; drop punctuation-only strings
        if not re.search(r"[a-zA-Z0-9]", clean):
            return False
        # Avoid 1-char strings unless they are real languages like C / R
        if len(clean) == 1 and lower not in {"c", "r"}:
            return False
        return True

    @staticmethod
    def _parse_json_items(text: str) -> list[dict[str, Any]]:
        """Safely extract JSON object from LLM response."""
        json_match = re.search(r"\{.*\}", text, re.DOTALL)
        if json_match:
            try:
                data = json.loads(json_match.group(0))
                items = data.get("items", [])
                if isinstance(items, list):
                    return [i for i in items if isinstance(i, dict)]
            except json.JSONDecodeError:
                pass
        return []
