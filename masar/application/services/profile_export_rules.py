"""Centralized normalization, deduplication, domain grouping, ordering, and status rules for Knowledge Profile PDF export.

Edit this module to adjust how raw Knowledge Profile entries are grouped, deduplicated,
ordered, and labeled for export without modifying underlying stored records.
"""

from datetime import date
import re
from typing import Iterable, Optional

from masar.domain.models.profile import ProfileItem

# ---------------------------------------------------------------------------
# 1. Canonical Equivalence & Display Capitalization Rules
# ---------------------------------------------------------------------------

# Maps punctuation/space-stripped lowercase tokens to a single canonical key.
CANONICAL_DISPLAY_EQUIVALENTS: dict[str, str] = {
    # Databases
    "sqlserver": "microsoftsqlserver",
    "microsoftsqlserver": "microsoftsqlserver",
    "mssql": "microsoftsqlserver",
    "oracle": "oraclesql",
    "oraclesql": "oraclesql",
    "postgres": "postgresql",
    "postgresql": "postgresql",
    "databasedesign": "relationaldatabasedesign",
    "relationaldatabasedesign": "relationaldatabasedesign",
    # Architecture & Concepts
    "oop": "objectorientedprogramming",
    "objectorientedprogramming": "objectorientedprogramming",
    "c#objectorientedprogramming": "objectorientedprogramming",
    "csharpobjectorientedprogramming": "objectorientedprogramming",
    "auth": "authentication",
    "authentication": "authentication",
    # AI / LLM
    "llmintegration": "llmintegration",
    "llmapiintegration": "llmintegration",
    # Frameworks & Libraries
    "aspnetcore": "aspnetcore",
    "aspnetcorewebapi": "aspnetcore",
    "efcore": "entityframeworkcore",
    "entityframeworkcore": "entityframeworkcore",
    "restfulapi": "restfulapis",
    "restfulapis": "restfulapis",
    "restapi": "restfulapis",
    "restapis": "restfulapis",
    "nextjs": "nextjs",
    "next": "nextjs",
    "reactjs": "react",
    "react": "react",
    "vuejs": "vue",
    "vue": "vue",
    "angularjs": "angular",
    "angular": "angular",
    "nodejs": "nodejs",
    "node": "nodejs",
    "expressjs": "express",
    "express": "express",
    "tailwind": "tailwindcss",
    "tailwindcss": "tailwindcss",
    "vscode": "vscode",
    "visualstudiocode": "vscode",
    "csharp": "c#",
    "cpp": "c++",
    "fsharp": "f#",
}

# Preferred clean label used ONLY when merging two colliding canonical variants.
CANONICAL_MERGED_LABELS: dict[str, str] = {
    "microsoftsqlserver": "Microsoft SQL Server",
    "oraclesql": "Oracle SQL",
    "objectorientedprogramming": "Object-Oriented Programming",
    "llmintegration": "LLM Integration",
    "aspnetcore": "ASP.NET Core",
    "entityframeworkcore": "Entity Framework Core",
    "restfulapis": "RESTful APIs",
    "nextjs": "Next.js",
    "react": "React",
    "nodejs": "Node.js",
    "tailwindcss": "Tailwind CSS",
    "relationaldatabasedesign": "Relational Database Design",
    "authentication": "Authentication",
    "postgresql": "PostgreSQL",
}

LEVEL_RANK: dict[str, int] = {
    "expert": 4,
    "advanced": 3,
    "intermediate": 2,
    "beginner": 1,
}

_MINOR_WORDS = {"and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "via", "vs", "with"}

# ---------------------------------------------------------------------------
# 2. Domain Skill Grouping Rules (Ordered as displayed in PDF)
# ---------------------------------------------------------------------------

SPOKEN_LANGUAGE_KEYS: frozenset[str] = frozenset(
    {
        "arabic",
        "english",
        "french",
        "spanish",
        "german",
        "turkish",
        "italian",
        "portuguese",
        "russian",
        "japanese",
        "korean",
        "mandarin",
        "chinese",
        "hindi",
        "urdu",
    }
)

PROGRAMMING_LANGUAGE_KEYS: frozenset[str] = frozenset(
    {
        "c#",
        "c++",
        "f#",
        "c",
        "python",
        "java",
        "typescript",
        "javascript",
        "sql",
        "tsql",
        "plsql",
        "r",
        "go",
        "golang",
        "rust",
        "php",
        "ruby",
        "kotlin",
        "swift",
        "dart",
        "scala",
        "bash",
        "powershell",
    }
)

# Ordered technical domain groups and their canonical / normalized member keys.
DOMAIN_GROUP_RULES: tuple[tuple[str, frozenset[str]], ...] = (
    (
        "Backend & Architecture",
        frozenset(
            {
                "aspnetcore",
                "dotnet",
                ".net",
                "entityframeworkcore",
                "adonet",
                "fastapi",
                "sqlalchemy",
                "drogonframework",
                "restfulapis",
                "jwtauthentication",
                "authentication",
                "objectorientedprogramming",
                "cleanarchitecture",
                "3tierarchitecture",
                "separationofconcerns",
                "modulardesign",
                "datastructuresandalgorithms",
                "rolebasedaccesscontrol",
                "bitmaskpermissions",
                "rulebasedworkflows",
                "courserecommendationlogic",
                "crudoperations",
                "filebasedstorage",
                "windowsforms",
                "django",
                "flask",
                "spring",
                "springboot",
                "nodejs",
                "express",
                "graphql",
                "grpc",
                "microservices",
            }
        ),
    ),
    (
        "AI / LLM Engineering",
        frozenset(
            {
                "aiagents",
                "llmintegration",
                "llmengineeringfundamentals",
                "promptengineering",
                "toolcalling",
                "contextmanagement",
                "humanintheloop",
                "rag",
                "langchain",
                "openai",
                "openrouter",
                "machinelearning",
                "deeplearning",
            }
        ),
    ),
    (
        "Databases & Data",
        frozenset(
            {
                "microsoftsqlserver",
                "postgresql",
                "sqlite",
                "oraclesql",
                "relationaldatabasedesign",
                "redis",
                "mysql",
                "mongodb",
                "powerbi",
                "tableau",
                "excel",
                "pythonpandas",
                "pandas",
                "numpy",
                "dataanalysis",
            }
        ),
    ),
    (
        "Frontend & Web",
        frozenset(
            {
                "react",
                "nextjs",
                "tailwindcss",
                "jsfjavaserverfaces",
                "jsf",
                "primefaces",
                "xhtml",
                "html",
                "css",
                "vue",
                "angular",
                "svelte",
                "redux",
            }
        ),
    ),
    (
        "DevOps, Cloud & Tools",
        frozenset(
            {
                "docker",
                "azure",
                "aws",
                "gcp",
                "kubernetes",
                "git",
                "github",
                "gitgithub",
                "gitlab",
                "visualstudio",
                "vscode",
                "postman",
                "sqlservermanagementstudio",
                "swaggeropenapi",
                "linux",
                "githubactions",
                "cicd",
                "terraform",
                "nginx",
            }
        ),
    ),
)

DOMAIN_GROUP_DISPLAY_ORDER: tuple[str, ...] = (
    "Backend & Architecture",
    "AI / LLM Engineering",
    "Databases & Data",
    "Frontend & Web",
    "DevOps, Cloud & Tools",
    "Programming Languages",
    "Spoken Languages",
    "Foundations & Other",
)

# ---------------------------------------------------------------------------
# 3. Date & Status Parsing Helpers
# ---------------------------------------------------------------------------

_MONTH_NUMBERS: dict[str, int] = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}
_MONTH_YEAR_RE = re.compile(
    r"\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(20\d{2}|19\d{2})\b",
    re.IGNORECASE,
)
_ISO_YM_RE = re.compile(r"\b(20\d{2}|19\d{2})[-/](0?[1-9]|1[0-2])\b")
_QUARTER_RE = re.compile(r"\bQ([1-4])\s+(20\d{2}|19\d{2})\b", re.IGNORECASE)
_YEAR_RE = re.compile(r"\b(20\d{2}|19\d{2})\b")


def canonical_display_key(name: str) -> str:
    """Normalize a skill or technology name into a canonical deduplication key."""
    lowered = name.strip().lower()
    if lowered in {"c#", "c++", "f#", ".net"}:
        return lowered
    stripped = re.sub(r"[\s._\-/(),]+", "", lowered)
    return CANONICAL_DISPLAY_EQUIVALENTS.get(stripped, stripped)


def format_skill_display_name(name: str) -> str:
    """Apply consistent, conservative capitalization while preserving technical casing."""
    clean = re.sub(r"\s+", " ", name.strip())
    if not clean:
        return ""

    tokens = clean.split(" ")
    formatted_tokens: list[str] = []
    for idx, token in enumerate(tokens):
        is_edge = idx == 0 or idx == len(tokens) - 1
        if any(ch.isupper() for ch in token[1:]) or token.startswith(".") or "/" in token:
            formatted_tokens.append(token)
            continue

        bare = token.strip("()[]{},:;\"'")
        lower_bare = bare.lower()
        if not is_edge and lower_bare in _MINOR_WORDS and token == lower_bare:
            formatted_tokens.append(token)
            continue

        if "-" in token and not token.startswith("-"):
            parts = token.split("-")
            formatted_parts: list[str] = []
            for p_idx, part in enumerate(parts):
                if not part:
                    formatted_parts.append(part)
                elif any(ch.isupper() for ch in part[1:]):
                    formatted_parts.append(part)
                elif p_idx > 0 and part.lower() in _MINOR_WORDS and part == part.lower():
                    formatted_parts.append(part)
                elif part[0].islower():
                    formatted_parts.append(part[0].upper() + part[1:])
                else:
                    formatted_parts.append(part)
            formatted_tokens.append("-".join(formatted_parts))
            continue

        if token[0].islower():
            formatted_tokens.append(token[0].upper() + token[1:])
        else:
            formatted_tokens.append(token)

    return " ".join(formatted_tokens)


def assign_technical_group(item: ProfileItem) -> str:
    """Classify a skill/technology/language/knowledge item into a clean recruiter domain group."""
    key = canonical_display_key(item.name)
    raw_stripped = re.sub(r"[\s._\-/(),]+", "", item.name.strip().lower())

    if key in SPOKEN_LANGUAGE_KEYS or raw_stripped in SPOKEN_LANGUAGE_KEYS:
        return "Spoken Languages"

    if item.category == "language" and (
        key in PROGRAMMING_LANGUAGE_KEYS or raw_stripped in PROGRAMMING_LANGUAGE_KEYS
    ):
        return "Programming Languages"

    if key in PROGRAMMING_LANGUAGE_KEYS and item.category in ("skill", "technology", "language"):
        return "Programming Languages"

    for group_name, keys in DOMAIN_GROUP_RULES:
        if key in keys or raw_stripped in keys:
            return group_name

    # Keyword heuristics for novel custom user entries
    lower_name = item.name.lower()
    if any(k in lower_name for k in ("llm", "prompt", "ai ", "rag", "agent", "embedding")):
        return "AI / LLM Engineering"
    if any(k in lower_name for k in ("sql", "database", "redis", "mongo", "analytics", "bi ")):
        return "Databases & Data"
    if any(k in lower_name for k in ("react", "next", "css", "html", "ui", "frontend")):
        return "Frontend & Web"
    if any(k in lower_name for k in ("docker", "kubernetes", "aws", "azure", "cloud", "ci/cd", "git")):
        return "DevOps, Cloud & Tools"
    if any(k in lower_name for k in ("api", "backend", "architecture", "auth", "server", "oop")):
        return "Backend & Architecture"

    if item.category == "language":
        return "Spoken Languages"

    return "Foundations & Other"


def deduplicate_and_group_skills(
    items: Iterable[ProfileItem],
) -> dict[str, list[ProfileItem]]:
    """Merge canonical duplicates globally, group by technical domain, and sort strictly by level."""
    merged_by_key: dict[str, ProfileItem] = {}

    def _score(item: ProfileItem) -> tuple[int, int, int, int]:
        lvl = LEVEL_RANK.get((item.level or "").lower(), 0)
        has_desc = 1 if (item.description and item.description.strip()) else 0
        # Prefer explicit language category for programming languages when colliding with skills
        lang_pref = 1 if item.category == "language" else 0
        punct = 1 if ("." in item.name or " " in item.name) else 0
        return (lvl, has_desc, lang_pref, punct)

    def _merge_two(primary: ProfileItem, secondary: ProfileItem, merged_name: str) -> ProfileItem:
        best, other = (primary, secondary) if _score(primary) >= _score(secondary) else (secondary, primary)
        best_lvl = LEVEL_RANK.get((best.level or "").lower(), 0)
        other_lvl = LEVEL_RANK.get((other.level or "").lower(), 0)
        chosen_level = best.level if best_lvl >= other_lvl else other.level

        best_desc = (best.description or "").strip()
        other_desc = (other.description or "").strip()
        chosen_desc = best_desc or other_desc or None
        chosen_category = (
            "language"
            if ("language" in (best.category, other.category) and canonical_display_key(merged_name) in PROGRAMMING_LANGUAGE_KEYS)
            else best.category
        )

        return ProfileItem(
            id=best.id,
            user_id=best.user_id,
            category=chosen_category,
            name=merged_name,
            level=chosen_level,
            description=chosen_desc,
            duration=best.duration or other.duration,
            tools_used=list(dict.fromkeys([*best.tools_used, *other.tools_used])),
            organization=best.organization or other.organization,
            role=best.role or other.role,
            start_date=best.start_date or other.start_date,
            end_date=best.end_date or other.end_date,
            is_current=best.is_current or other.is_current,
            highlights=list(dict.fromkeys([*best.highlights, *other.highlights])),
            status=best.status or other.status,
            is_confirmed=best.is_confirmed,
            source_type=best.source_type,
            source_id=best.source_id,
            created_at=best.created_at,
            updated_at=best.updated_at,
        )

    for item in items:
        key = canonical_display_key(item.name) or item.name.strip().lower()
        existing = merged_by_key.get(key)
        if existing is None:
            merged_by_key[key] = item
        else:
            canonical_label = CANONICAL_MERGED_LABELS.get(key)
            if canonical_label is None:
                winner = existing if _score(existing) >= _score(item) else item
                canonical_label = format_skill_display_name(winner.name)
            merged_by_key[key] = _merge_two(existing, item, canonical_label)

    grouped: dict[str, list[ProfileItem]] = {name: [] for name in DOMAIN_GROUP_DISPLAY_ORDER}
    for item in merged_by_key.values():
        group_name = assign_technical_group(item)
        grouped.setdefault(group_name, []).append(item)

    result: dict[str, list[ProfileItem]] = {}
    for group_name in DOMAIN_GROUP_DISPLAY_ORDER:
        bucket = grouped.get(group_name, [])
        if not bucket:
            continue
        result[group_name] = sorted(
            bucket,
            key=lambda i: (
                -LEVEL_RANK.get((i.level or "").lower(), 0),
                format_skill_display_name(i.name).lower(),
            ),
        )
    return result


def parse_year_month(text: Optional[str]) -> Optional[tuple[int, int]]:
    """Extract (year, month) from strings like 'June 2026', '2026-06', 'Q3 2027', or '2026'."""
    if not text or not text.strip():
        return None
    clean = text.strip()
    if re.search(r"\b(present|current|ongoing|now)\b", clean, re.IGNORECASE):
        return (9999, 12)

    ym_matches = list(_ISO_YM_RE.finditer(clean))
    if ym_matches:
        m = ym_matches[-1]
        return (int(m.group(1)), int(m.group(2)))

    month_matches = list(_MONTH_YEAR_RE.finditer(clean))
    if month_matches:
        m = month_matches[-1]
        return (int(m.group(2)), _MONTH_NUMBERS[m.group(1).lower()])

    q_matches = list(_QUARTER_RE.finditer(clean))
    if q_matches:
        m = q_matches[-1]
        return (int(m.group(2)), int(m.group(1)) * 3)

    year_matches = list(_YEAR_RE.finditer(clean))
    if year_matches:
        return (int(year_matches[-1].group(1)), 12)

    return None


def _extract_start_and_end_ym(item: ProfileItem) -> tuple[Optional[tuple[int, int]], Optional[tuple[int, int]]]:
    """Resolve best-effort (start_ym, end_ym) from structured fields and duration text."""
    start_ym = parse_year_month(item.start_date)
    end_ym: Optional[tuple[int, int]] = (9999, 12) if item.is_current else parse_year_month(item.end_date)

    dur = (item.duration or "").strip()
    if dur:
        parts = re.split(r"\s+[-–—]\s+|\s+to\s+", dur, maxsplit=1, flags=re.IGNORECASE)
        if len(parts) == 2:
            if start_ym is None:
                start_ym = parse_year_month(parts[0])
            if end_ym is None:
                end_ym = parse_year_month(parts[1])
        elif end_ym is None:
            end_ym = parse_year_month(dur)

    if end_ym is None and start_ym is not None and not item.is_current:
        end_ym = start_ym
    return start_ym, end_ym


def derive_record_status(item: ProfileItem, *, reference_date: date) -> Optional[str]:
    """Derive accurate, non-stale status from item dates relative to reference_date."""
    start_ym, end_ym = _extract_start_and_end_ym(item)
    ref_ym = (reference_date.year, reference_date.month)

    if item.category == "education":
        if end_ym == (9999, 12):
            return "In Progress"
        if end_ym is not None:
            if end_ym < ref_ym:
                haystack = f"{item.name} {item.description or ''}".lower()
                is_degree = any(
                    kw in haystack
                    for kw in ("b.sc", "bsc", "bachelor", "master", "m.sc", "ph.d", "degree", "diploma", "university")
                )
                return "Graduated" if is_degree else "Completed"
            if end_ym > ref_ym:
                return "Expected" if item.status != "in_progress" else "In Progress"
            return "In Progress"
        if item.status == "completed":
            return "Completed"
        if item.status == "in_progress":
            return "In Progress"
        if item.status == "paused":
            return "Paused"
        return None

    if item.category == "project":
        if item.is_current or end_ym == (9999, 12):
            return "In Progress"
        if end_ym is not None:
            if end_ym <= ref_ym:
                return "Completed"
            return "In Progress"
        if item.status == "completed":
            return "Completed"
        if item.status in ("in_progress", "active"):
            return "In Progress"
        if item.status == "paused":
            return "Paused"
        return None

    if item.category == "experience":
        if item.is_current or end_ym == (9999, 12):
            return "Current"
        if item.status == "paused":
            return "Paused"
        return None

    # Goals and other timeline items
    mapping = {
        "active": "Active",
        "in_progress": "In Progress",
        "completed": "Completed",
        "paused": "Paused",
    }
    if item.status and item.status in mapping:
        return mapping[item.status]
    if item.is_current:
        return "Active"
    return None


def clean_stale_education_highlight(highlight: str, *, item: ProfileItem, reference_date: date) -> str:
    """Normalize stale 'Graduation expected <past date>' wording when graduation date has passed."""
    clean = highlight.strip()
    derived = derive_record_status(item, reference_date=reference_date)
    if derived != "Graduated":
        return clean
    match = re.match(r"^graduation\s+expected\s+(.+)$", clean, flags=re.IGNORECASE)
    if match:
        return f"Graduated {match.group(1).strip()}"
    return clean


def timeline_sort_key(
    item: ProfileItem,
    *,
    reference_date: date,
) -> tuple[int, int, int, int, int, float, str]:
    """Order timeline items: in-progress/current first, then reverse-chronological newest first."""
    derived_status = derive_record_status(item, reference_date=reference_date)
    is_active = derived_status in ("In Progress", "Current", "Active")
    start_ym, end_ym = _extract_start_and_end_ym(item)

    end_y, end_m = end_ym if end_ym is not None else (0, 0)
    start_y, start_m = start_ym if start_ym is not None else (0, 0)

    return (
        0 if is_active else 1,
        -end_y,
        -end_m,
        -start_y,
        -start_m,
        -(item.updated_at or item.created_at).timestamp(),
        item.name.lower(),
    )
