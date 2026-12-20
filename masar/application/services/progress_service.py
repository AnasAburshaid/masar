"""Progress application service."""

from collections import defaultdict

from masar.application.interfaces.repositories import (
    JourneyRepository,
    LearningObjectiveRepository,
    ProjectRequirementRepository,
    SectionRepository,
    TopicRepository,
)
from masar.application.services._ownership import verify_topic_ownership
from masar.domain.exceptions import (
    AccessDeniedError,
    JourneyNotFoundError,
    SectionNotFoundError,
)
from masar.domain.models import (
    ItemProgress,
    Journey,
    LearningObjective,
    Progress,
    ProjectRequirement,
    Section,
    Topic,
)


class ProgressService:
    """Service responsible for calculating granular learning progress across levels."""

    def __init__(
        self,
        journey_repository: JourneyRepository,
        section_repository: SectionRepository,
        topic_repository: TopicRepository,
        learning_objective_repository: LearningObjectiveRepository | None = None,
        project_requirement_repository: ProjectRequirementRepository | None = None,
    ) -> None:
        self._journey_repo = journey_repository
        self._section_repo = section_repository
        self._topic_repo = topic_repository
        self._objective_repo = learning_objective_repository
        self._requirement_repo = project_requirement_repository

    def _build_item_progress(self, topic: Topic) -> ItemProgress:
        topic_id = topic.id or 0
        if topic.is_project and self._requirement_repo is not None and topic.id is not None:
            requirements = self._requirement_repo.get_by_topic_id(topic.id)
            if requirements:
                completed = sum(1 for item in requirements if item.is_completed)
                total = len(requirements)
                return ItemProgress(
                    topic_id=topic_id,
                    title=topic.title,
                    item_type=topic.item_type,
                    completed_items=completed,
                    total_items=total,
                    is_complete=(completed == total),
                    uses_child_items=True,
                )
        elif not topic.is_project and self._objective_repo is not None and topic.id is not None:
            objectives = self._objective_repo.get_by_topic_id(topic.id)
            if objectives:
                completed = sum(1 for item in objectives if item.is_completed)
                total = len(objectives)
                return ItemProgress(
                    topic_id=topic_id,
                    title=topic.title,
                    item_type=topic.item_type,
                    completed_items=completed,
                    total_items=total,
                    is_complete=(completed == total),
                    uses_child_items=True,
                )

        # Fallback for legacy topics or items with zero child sub-items
        return ItemProgress(
            topic_id=topic_id,
            title=topic.title,
            item_type=topic.item_type,
            completed_items=1 if topic.is_completed else 0,
            total_items=1,
            is_complete=topic.is_completed,
            uses_child_items=False,
        )

    @staticmethod
    def _aggregate_progress(item_progresses: list[ItemProgress]) -> Progress:
        total_topics = len(item_progresses)
        completed_topics = sum(1 for item in item_progresses if item.is_complete)
        completed_subitems = sum(item.completed_items for item in item_progresses if item.uses_child_items)
        total_subitems = sum(item.total_items for item in item_progresses if item.uses_child_items)

        completed_projects = sum(
            1 for item in item_progresses if item.item_type == "project" and item.is_complete
        )
        total_projects = sum(1 for item in item_progresses if item.item_type == "project")
        completed_modules = sum(
            1 for item in item_progresses if item.item_type != "project" and item.is_complete
        )
        total_modules = total_topics - total_projects

        # Granular unit computation: child-backed items contribute actual sub-items;
        # leaf topics without children count as 1 unit each for backward compatibility.
        unit_completed = sum(item.completed_items for item in item_progresses)
        unit_total = sum(item.total_items for item in item_progresses)
        granular_pct = round((unit_completed / unit_total) * 100.0, 1) if unit_total > 0 else 0.0

        return Progress(
            completed_topics=completed_topics,
            total_topics=total_topics,
            completed_subitems=completed_subitems,
            total_subitems=total_subitems,
            completed_modules=completed_modules,
            total_modules=total_modules,
            completed_projects=completed_projects,
            total_projects=total_projects,
            granular_percentage=granular_pct,
        )

    def _verify_journey(self, journey_id: int, user_id: int | None) -> Journey:
        journey = self._journey_repo.get_by_id(journey_id)
        if journey is None:
            raise JourneyNotFoundError(f"Journey with ID {journey_id} not found.")
        if user_id is not None and journey.user_id is not None and journey.user_id != user_id:
            raise AccessDeniedError("You do not have permission to view progress for this journey.")
        return journey

    def _verify_section(self, section_id: int, user_id: int | None) -> Section:
        section = self._section_repo.get_by_id(section_id)
        if section is None:
            raise SectionNotFoundError(f"Section with ID {section_id} not found.")
        if user_id is not None:
            journey = self._journey_repo.get_by_id(section.journey_id)
            if journey is not None and journey.user_id is not None and journey.user_id != user_id:
                raise AccessDeniedError("You do not have permission to view progress for this section.")
        return section

    def calculate_topic_progress(
        self,
        topic_id: int,
        user_id: int | None = None,
    ) -> ItemProgress:
        """Calculate completion progress for a single module, topic, or project."""
        topic = verify_topic_ownership(
            topic_id,
            user_id,
            topic_repository=self._topic_repo,
            section_repository=self._section_repo,
            journey_repository=self._journey_repo,
            error_message="You do not have permission to view progress for this learning item.",
        )
        return self._build_item_progress(topic)

    @staticmethod
    def _build_item_progress_from_maps(
        topic: Topic,
        objectives_by_topic: dict[int, list[LearningObjective]],
        requirements_by_topic: dict[int, list[ProjectRequirement]],
    ) -> ItemProgress:
        topic_id = topic.id or 0
        if topic.is_project:
            requirements = requirements_by_topic.get(topic_id)
            if requirements:
                completed = sum(1 for item in requirements if item.is_completed)
                total = len(requirements)
                return ItemProgress(
                    topic_id=topic_id,
                    title=topic.title,
                    item_type=topic.item_type,
                    completed_items=completed,
                    total_items=total,
                    is_complete=(completed == total),
                    uses_child_items=True,
                )
        else:
            objectives = objectives_by_topic.get(topic_id)
            if objectives:
                completed = sum(1 for item in objectives if item.is_completed)
                total = len(objectives)
                return ItemProgress(
                    topic_id=topic_id,
                    title=topic.title,
                    item_type=topic.item_type,
                    completed_items=completed,
                    total_items=total,
                    is_complete=(completed == total),
                    uses_child_items=True,
                )

        return ItemProgress(
            topic_id=topic_id,
            title=topic.title,
            item_type=topic.item_type,
            completed_items=1 if topic.is_completed else 0,
            total_items=1,
            is_complete=topic.is_completed,
            uses_child_items=False,
        )

    def _load_child_maps_for_topics(
        self, topics: list[Topic]
    ) -> tuple[dict[int, list[LearningObjective]], dict[int, list[ProjectRequirement]]]:
        module_topic_ids = [t.id for t in topics if t.id is not None and not t.is_project]
        project_topic_ids = [t.id for t in topics if t.id is not None and t.is_project]

        objectives_by_topic: dict[int, list[LearningObjective]] = defaultdict(list)
        if self._objective_repo is not None and module_topic_ids:
            for obj in self._objective_repo.get_by_topic_ids(module_topic_ids):
                objectives_by_topic[obj.topic_id].append(obj)

        requirements_by_topic: dict[int, list[ProjectRequirement]] = defaultdict(list)
        if self._requirement_repo is not None and project_topic_ids:
            for req in self._requirement_repo.get_by_topic_ids(project_topic_ids):
                requirements_by_topic[req.topic_id].append(req)

        return objectives_by_topic, requirements_by_topic

    def calculate_section_detailed_progress(
        self,
        section_id: int,
        user_id: int | None = None,
    ) -> tuple[Section, Progress, list[ItemProgress]]:
        """Calculate section progress together with per-item progress breakdown."""
        section = self._verify_section(section_id, user_id)
        topics = self._topic_repo.get_by_section_id(section_id)
        objectives_by_topic, requirements_by_topic = self._load_child_maps_for_topics(topics)
        items = [
            self._build_item_progress_from_maps(topic, objectives_by_topic, requirements_by_topic)
            for topic in topics
        ]
        return section, self._aggregate_progress(items), items

    def calculate_section_progress(
        self,
        section_id: int,
        user_id: int | None = None,
    ) -> Progress:
        """Calculate progress for a specific section."""
        _, progress, _ = self.calculate_section_detailed_progress(section_id, user_id=user_id)
        return progress

    def calculate_journey_granular_progress(
        self,
        journey_id: int,
        user_id: int | None = None,
    ) -> tuple[Journey, Progress, list[tuple[Section, Progress, list[ItemProgress]]]]:
        """Calculate overall journey progress along with section and item breakdowns."""
        journey = self._verify_journey(journey_id, user_id)
        sections = self._section_repo.get_by_journey_id(journey_id)
        section_ids = [s.id for s in sections if s.id is not None]
        all_topics = self._topic_repo.get_by_section_ids(section_ids) if section_ids else []
        topics_by_section: dict[int, list[Topic]] = defaultdict(list)
        for topic in all_topics:
            topics_by_section[topic.section_id].append(topic)

        objectives_by_topic, requirements_by_topic = self._load_child_maps_for_topics(all_topics)

        section_entries: list[tuple[Section, Progress, list[ItemProgress]]] = []
        all_items: list[ItemProgress] = []
        for section in sections:
            if section.id is None:
                continue
            sec_topics = topics_by_section.get(section.id, [])
            items = [
                self._build_item_progress_from_maps(
                    topic, objectives_by_topic, requirements_by_topic
                )
                for topic in sec_topics
            ]
            section_progress = self._aggregate_progress(items)
            section_entries.append((section, section_progress, items))
            all_items.extend(items)

        overall = self._aggregate_progress(all_items)
        return journey, overall, section_entries

    def calculate_all_journeys_progress(
        self,
        user_id: int,
    ) -> list[tuple[Journey, Progress, list[tuple[Section, Progress, list[ItemProgress]]]]]:
        """Batch-calculate overall, section, and item progress for all journeys of a user."""
        journeys = self._journey_repo.get_by_user_id(user_id)
        journey_ids = [j.id for j in journeys if j.id is not None]
        if not journey_ids:
            return []

        all_sections = self._section_repo.get_by_journey_ids(journey_ids)
        sections_by_journey: dict[int, list[Section]] = defaultdict(list)
        section_ids: list[int] = []
        for section in all_sections:
            sections_by_journey[section.journey_id].append(section)
            if section.id is not None:
                section_ids.append(section.id)

        all_topics = self._topic_repo.get_by_section_ids(section_ids) if section_ids else []
        topics_by_section: dict[int, list[Topic]] = defaultdict(list)
        for topic in all_topics:
            topics_by_section[topic.section_id].append(topic)

        objectives_by_topic, requirements_by_topic = self._load_child_maps_for_topics(all_topics)

        results: list[tuple[Journey, Progress, list[tuple[Section, Progress, list[ItemProgress]]]]] = []
        for journey in journeys:
            if journey.id is None:
                continue
            section_entries: list[tuple[Section, Progress, list[ItemProgress]]] = []
            all_items: list[ItemProgress] = []
            for section in sections_by_journey.get(journey.id, []):
                if section.id is None:
                    continue
                sec_topics = topics_by_section.get(section.id, [])
                items = [
                    self._build_item_progress_from_maps(
                        topic, objectives_by_topic, requirements_by_topic
                    )
                    for topic in sec_topics
                ]
                sec_prog = self._aggregate_progress(items)
                section_entries.append((section, sec_prog, items))
                all_items.extend(items)
            results.append((journey, self._aggregate_progress(all_items), section_entries))
        return results

    def calculate_journey_detailed_progress(
        self,
        journey_id: int,
        user_id: int | None = None,
    ) -> tuple[Journey, Progress, list[tuple[Section, Progress]]]:
        """Calculate progress for a journey along with per-section progress breakdown."""
        journey, overall, granular = self.calculate_journey_granular_progress(journey_id, user_id=user_id)
        return journey, overall, [(sec, prog) for sec, prog, _ in granular]

    def calculate_journey_progress(
        self,
        journey_id: int,
        user_id: int | None = None,
    ) -> Progress:
        """Calculate overall progress for a learning journey."""
        _, overall, _ = self.calculate_journey_granular_progress(journey_id, user_id=user_id)
        return overall
