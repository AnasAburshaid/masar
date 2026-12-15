"""Progress domain value objects."""

from dataclasses import dataclass


@dataclass(frozen=True)
class ItemProgress:
    """Represents completion progress for an individual module, topic, or project."""

    topic_id: int
    title: str
    item_type: str
    completed_items: int
    total_items: int
    is_complete: bool
    uses_child_items: bool = False

    def __post_init__(self) -> None:
        if self.completed_items < 0:
            raise ValueError("Completed items count cannot be negative.")
        if self.total_items < 0:
            raise ValueError("Total items count cannot be negative.")
        if self.completed_items > self.total_items:
            raise ValueError("Completed items cannot exceed total items.")

    @property
    def percentage(self) -> float:
        """Return completion percentage rounded to one decimal place."""
        if self.total_items == 0:
            return 100.0 if self.is_complete else 0.0
        return round((self.completed_items / self.total_items) * 100.0, 1)


@dataclass(frozen=True)
class Progress:
    """Represents completion progress for learning topics, modules, projects, and sections."""

    completed_topics: int
    total_topics: int
    completed_subitems: int = 0
    total_subitems: int = 0
    completed_modules: int = 0
    total_modules: int = 0
    completed_projects: int = 0
    total_projects: int = 0
    granular_percentage: float | None = None

    def __post_init__(self) -> None:
        if self.completed_topics < 0:
            raise ValueError("Completed topics count cannot be negative.")
        if self.total_topics < 0:
            raise ValueError("Total topics count cannot be negative.")
        if self.completed_topics > self.total_topics:
            raise ValueError("Completed topics cannot exceed total topics.")
        if self.completed_subitems < 0 or self.total_subitems < 0:
            raise ValueError("Sub-item counts cannot be negative.")
        if self.completed_subitems > self.total_subitems:
            raise ValueError("Completed sub-items cannot exceed total sub-items.")

    @property
    def percentage(self) -> float:
        """Return topic-level completion percentage rounded to one decimal place."""
        if self.total_topics == 0:
            return 0.0
        return round((self.completed_topics / self.total_topics) * 100.0, 1)

    @property
    def detailed_percentage(self) -> float:
        """Return granular percentage incorporating child objectives and requirements."""
        if self.granular_percentage is not None:
            return round(self.granular_percentage, 1)
        return self.percentage

    @property
    def formatted(self) -> str:
        """Return formatted progress string."""
        return f"{self.percentage:.1f}% ({self.completed_topics}/{self.total_topics} topics)"

    def progress_bar(self, width: int = 10) -> str:
        """Return an ASCII progress bar."""
        if self.total_topics == 0:
            return "[" + " " * width + "]"
        filled = int(round((self.completed_topics / self.total_topics) * width))
        filled = min(width, max(0, filled))
        bar = "=" * filled + " " * (width - filled)
        return f"[{bar}]"

    @property
    def is_complete(self) -> bool:
        """Return True if all topics are completed and total topics > 0."""
        return self.total_topics > 0 and self.completed_topics == self.total_topics

    def __str__(self) -> str:
        """Return user-friendly formatted progress."""
        return self.formatted
