"""Abstract PDF renderer contract and structured document DTOs for Knowledge Profile export."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Optional


@dataclass(frozen=True)
class ProfileLink:
    """Preserved hyperlink extracted from profile bio, items, or supporting documents."""

    label: str
    url: str
    display_text: str


@dataclass(frozen=True)
class ProfileExportSkillEntry:
    """Normalized skill, technology, language, or domain knowledge record for PDF export."""

    name: str
    level: Optional[str] = None
    context: Optional[str] = None
    description: Optional[str] = None
    links: list[ProfileLink] = field(default_factory=list)


@dataclass(frozen=True)
class ProfileExportGlanceGroup:
    """Compact summary row grouping strongest skills for a technical domain."""

    category: str
    skills: list[str] = field(default_factory=list)
    additional_count: int = 0


@dataclass(frozen=True)
class ProfileExportSkillGroup:
    """Named category grouping full detailed technical or domain skills."""

    title: str
    items: list[ProfileExportSkillEntry] = field(default_factory=list)


@dataclass(frozen=True)
class ProfileExportRecord:
    """Normalized experience, project, education, or goal record for PDF export."""

    title: str
    subtitle: Optional[str] = None
    timeframe: Optional[str] = None
    status_label: Optional[str] = None
    description: Optional[str] = None
    highlights: list[str] = field(default_factory=list)
    tools_used: list[str] = field(default_factory=list)
    links: list[ProfileLink] = field(default_factory=list)


@dataclass(frozen=True)
class ProfileExportDocument:
    """Structured, non-empty sections assembled for rendering a Knowledge Profile PDF."""

    display_name: str
    email: str
    generated_date: str
    headline: Optional[str] = None
    summary: Optional[str] = None
    confirmed_count: int = 0
    category_count: int = 0
    profile_links: list[ProfileLink] = field(default_factory=list)
    skills_glance: list[ProfileExportGlanceGroup] = field(default_factory=list)
    projects: list[ProfileExportRecord] = field(default_factory=list)
    experiences: list[ProfileExportRecord] = field(default_factory=list)
    education: list[ProfileExportRecord] = field(default_factory=list)
    goals: list[ProfileExportRecord] = field(default_factory=list)
    detailed_skill_groups: list[ProfileExportSkillGroup] = field(default_factory=list)


class ProfilePdfRenderer(ABC):
    """Abstract interface for rendering a Knowledge Profile document to PDF bytes."""

    @abstractmethod
    def render(self, document: ProfileExportDocument) -> bytes:
        """Render a structured Knowledge Profile export document into PDF bytes."""
        raise NotImplementedError
