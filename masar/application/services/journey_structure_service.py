"""Application service coordinating atomic persistence and aggregated retrieval of enriched journeys."""

from collections import defaultdict
from dataclasses import dataclass, field

from masar.application.schemas.journey_generation import GeneratedJourneyDraftSchema
from masar.application.services.document_service import DocumentService
from masar.application.services.journey_generation_service import (
    GeneratedJourneyPlan,
    JourneyGenerationService,
)
from masar.application.services.journey_service import JourneyService
from masar.application.services.learning_objective_service import LearningObjectiveService
from masar.application.services.note_service import NoteService
from masar.application.services.progress_service import ProgressService
from masar.application.services.project_requirement_service import (
    ProjectRequirementService,
)
from masar.application.services.section_service import SectionService
from masar.application.services.topic_service import TopicService
from masar.domain.models import (
    ItemProgress,
    Journey,
    LearningObjective,
    Note,
    Progress,
    ProjectDetails,
    ProjectRequirement,
    Section,
    Topic,
)


@dataclass(frozen=True)
class FullTopicDetail:
    """Aggregated topic/module/project with child objectives, requirements, notes, and progress."""

    topic: Topic
    progress: ItemProgress
    objectives: list[LearningObjective] = field(default_factory=list)
    requirements: list[ProjectRequirement] = field(default_factory=list)
    notes: list[Note] = field(default_factory=list)


@dataclass(frozen=True)
class FullSectionDetail:
    """Aggregated section/phase with child items and phase-level progress."""

    section: Section
    progress: Progress
    items: list[FullTopicDetail] = field(default_factory=list)


@dataclass(frozen=True)
class FullJourneyDetail:
    """Complete aggregated journey with overall progress and ordered phase details."""

    journey: Journey
    progress: Progress
    sections: list[FullSectionDetail] = field(default_factory=list)


class JourneyStructureService:
    """Coordinates full-tree journey persistence and rich hierarchical read models."""

    def __init__(
        self,
        journey_service: JourneyService,
        section_service: SectionService,
        topic_service: TopicService,
        objective_service: LearningObjectiveService,
        requirement_service: ProjectRequirementService,
        note_service: NoteService,
        progress_service: ProgressService,
        document_service: DocumentService | None = None,
        journey_generation_service: JourneyGenerationService | None = None,
    ) -> None:
        self._journey_service = journey_service
        self._section_service = section_service
        self._topic_service = topic_service
        self._objective_service = objective_service
        self._requirement_service = requirement_service
        self._note_service = note_service
        self._progress_service = progress_service
        self._document_service = document_service
        self._generation_service = journey_generation_service

    def persist_generated_plan(
        self,
        plan: GeneratedJourneyPlan,
        *,
        user_id: int | None,
    ) -> FullJourneyDetail:
        """Persist a validated GeneratedJourneyPlan atomically with rollback cleanup on error."""
        saved_journey = self._journey_service.create_journey(
            title=plan.journey.title,
            description=plan.journey.description,
            user_id=user_id,
            goals=list(plan.journey.goals),
            expected_outcomes=list(plan.journey.expected_outcomes),
            estimated_duration=plan.journey.estimated_duration,
            weekly_study_schedule=plan.journey.weekly_study_schedule,
            target_skills=list(plan.journey.target_skills),
        )
        journey_id = saved_journey.id or 0
        try:
            for phase in plan.phases:
                saved_section = self._section_service.create_section(
                    journey_id=journey_id,
                    title=phase.title,
                    user_id=user_id,
                    order=phase.order,
                    duration=phase.duration,
                    why_it_matters=phase.why_it_matters,
                    learning_objectives=list(phase.learning_objectives),
                    recommended_priorities=list(phase.recommended_priorities),
                )
                section_id = saved_section.id or 0
                for item in phase.items:
                    saved_topic = self._topic_service.create_topic(
                        section_id=section_id,
                        title=item.title,
                        user_id=user_id,
                        item_type=item.item_type,
                        order=item.order,
                        description=item.description,
                        project_details=item.project_details,
                    )
                    topic_id = saved_topic.id or 0
                    for objective in item.objectives:
                        self._objective_service.create_objective(
                            topic_id=topic_id,
                            description=objective.description,
                            order=objective.order,
                            user_id=user_id,
                        )
                    for requirement in item.requirements:
                        self._requirement_service.create_requirement(
                            topic_id=topic_id,
                            description=requirement.description,
                            requirement_type=requirement.requirement_type,
                            order=requirement.order,
                            user_id=user_id,
                        )
        except Exception:
            if journey_id > 0:
                self._journey_service.delete_journey(journey_id, user_id=user_id)
            raise

        return self.get_full_journey(journey_id, user_id=user_id)

    def persist_draft_schema(
        self,
        draft: GeneratedJourneyDraftSchema,
        *,
        user_id: int | None,
    ) -> FullJourneyDetail:
        """Convert a validated GeneratedJourneyDraftSchema directly into a persisted journey."""
        if self._generation_service is not None:
            plan = self._generation_service._build_validated_plan(
                draft, user_id=user_id, warnings=[]
            )
        else:
            # Build plan without requiring AI provider when persisting structured drafts directly
            from masar.application.services.journey_generation_service import (
                GeneratedItemPlan,
                GeneratedObjectiveSpec,
                GeneratedPhasePlan,
                GeneratedRequirementSpec,
            )

            journey = Journey(
                user_id=user_id,
                title=draft.title,
                description=draft.description,
                goals=list(draft.goals),
                expected_outcomes=list(draft.expected_outcomes),
                estimated_duration=draft.estimated_duration,
                weekly_study_schedule=draft.weekly_study_schedule,
                target_skills=list(draft.target_skills),
            )
            phases_plan: list[GeneratedPhasePlan] = []
            for p in draft.phases:
                items_plan: list[GeneratedItemPlan] = []
                for it in p.items:
                    pd = (
                        ProjectDetails(
                            description=it.project_details.description,
                            objectives=list(it.project_details.objectives),
                            deliverables=list(it.project_details.deliverables),
                            technologies=list(it.project_details.technologies),
                        )
                        if it.project_details is not None
                        else None
                    )
                    items_plan.append(
                        GeneratedItemPlan(
                            title=it.title,
                            item_type=it.item_type,
                            order=it.order,
                            description=it.description,
                            objectives=[
                                GeneratedObjectiveSpec(description=o.description, order=o.order)
                                for o in it.objectives
                            ],
                            project_details=pd,
                            requirements=[
                                GeneratedRequirementSpec(
                                    description=r.description,
                                    requirement_type=r.requirement_type,
                                    order=r.order,
                                )
                                for r in it.requirements
                            ],
                        )
                    )
                phases_plan.append(
                    GeneratedPhasePlan(
                        title=p.title,
                        order=p.order,
                        duration=p.duration,
                        why_it_matters=p.why_it_matters,
                        learning_objectives=list(p.learning_objectives),
                        recommended_priorities=list(p.recommended_priorities),
                        items=items_plan,
                    )
                )
            plan = GeneratedJourneyPlan(journey=journey, phases=phases_plan)

        return self.persist_generated_plan(plan, user_id=user_id)

    def generate_and_persist_from_document(
        self,
        document_id: int,
        *,
        user_id: int,
        extra_instructions: str = "",
    ) -> FullJourneyDetail:
        """Load an owned document, generate a structured journey via AI, and persist it cleanly."""
        if self._document_service is None or self._generation_service is None:
            raise RuntimeError(
                "DocumentService and JourneyGenerationService are required to generate journeys from documents."
            )
        doc = self._document_service.get_document(document_id=document_id, user_id=user_id)
        plan = self._generation_service.generate_from_document(
            doc,
            user_id=user_id,
            extra_instructions=extra_instructions,
        )
        return self.persist_generated_plan(plan, user_id=user_id)

    def _build_topic_detail(
        self,
        topic: Topic,
        item_progress: ItemProgress,
        *,
        user_id: int | None,
    ) -> FullTopicDetail:
        topic_id = topic.id or 0
        objectives = (
            self._objective_service.list_objectives(topic_id, user_id=user_id)
            if not topic.is_project and topic_id > 0
            else []
        )
        requirements = (
            self._requirement_service.list_requirements(topic_id, user_id=user_id)
            if topic.is_project and topic_id > 0
            else []
        )
        notes = (
            self._note_service.list_notes(topic_id, user_id=user_id)
            if topic_id > 0
            else []
        )
        return FullTopicDetail(
            topic=topic,
            progress=item_progress,
            objectives=objectives,
            requirements=requirements,
            notes=notes,
        )

    def _build_section_details_batched(
        self,
        granular_sections: list[tuple[Section, Progress, list[ItemProgress]]],
    ) -> list[FullSectionDetail]:
        section_ids = [sec.id for sec, _, _ in granular_sections if sec.id is not None]
        if not section_ids:
            return []

        all_topics = self._topic_service._topic_repository.get_by_section_ids(section_ids)
        topics_by_section: dict[int, list[Topic]] = defaultdict(list)
        all_topic_ids: list[int] = []
        module_topic_ids: list[int] = []
        project_topic_ids: list[int] = []
        for topic in all_topics:
            topics_by_section[topic.section_id].append(topic)
            if topic.id is not None:
                all_topic_ids.append(topic.id)
                if topic.is_project:
                    project_topic_ids.append(topic.id)
                else:
                    module_topic_ids.append(topic.id)

        objectives_by_topic: dict[int, list[LearningObjective]] = defaultdict(list)
        if module_topic_ids:
            for obj in self._objective_service._objective_repo.get_by_topic_ids(module_topic_ids):
                objectives_by_topic[obj.topic_id].append(obj)

        requirements_by_topic: dict[int, list[ProjectRequirement]] = defaultdict(list)
        if project_topic_ids:
            for req in self._requirement_service._requirement_repo.get_by_topic_ids(project_topic_ids):
                requirements_by_topic[req.topic_id].append(req)

        notes_by_topic: dict[int, list[Note]] = defaultdict(list)
        if all_topic_ids:
            for note in self._note_service._note_repository.get_by_topic_ids(all_topic_ids):
                notes_by_topic[note.topic_id].append(note)

        section_details: list[FullSectionDetail] = []
        for section, sec_progress, item_progresses in granular_sections:
            if section.id is None:
                continue
            progress_by_id = {item.topic_id: item for item in item_progresses}
            sec_topics = topics_by_section.get(section.id, [])
            items: list[FullTopicDetail] = []
            for topic in sec_topics:
                tid = topic.id or 0
                item_prog = progress_by_id.get(
                    tid,
                    ItemProgress(
                        topic_id=tid,
                        title=topic.title,
                        item_type=topic.item_type,
                        completed_items=1 if topic.is_completed else 0,
                        total_items=1,
                        is_complete=topic.is_completed,
                        uses_child_items=False,
                    ),
                )
                items.append(
                    FullTopicDetail(
                        topic=topic,
                        progress=item_prog,
                        objectives=objectives_by_topic.get(tid, []) if not topic.is_project else [],
                        requirements=requirements_by_topic.get(tid, []) if topic.is_project else [],
                        notes=notes_by_topic.get(tid, []),
                    )
                )
            section_details.append(
                FullSectionDetail(section=section, progress=sec_progress, items=items)
            )
        return section_details

    def get_full_section(
        self,
        section_id: int,
        *,
        user_id: int | None = None,
    ) -> FullSectionDetail:
        """Retrieve complete phase details, child modules/projects, checklists, notes, and progress."""
        section, progress, item_progresses = self._progress_service.calculate_section_detailed_progress(
            section_id, user_id=user_id
        )
        details = self._build_section_details_batched([(section, progress, item_progresses)])
        return details[0] if details else FullSectionDetail(section=section, progress=progress, items=[])

    def get_full_journey(
        self,
        journey_id: int,
        *,
        user_id: int | None = None,
    ) -> FullJourneyDetail:
        """Retrieve complete enriched journey roadmap, phases, items, checklists, notes, and progress."""
        journey, overall, granular_sections = self._progress_service.calculate_journey_granular_progress(
            journey_id, user_id=user_id
        )
        section_details = self._build_section_details_batched(granular_sections)
        return FullJourneyDetail(
            journey=journey,
            progress=overall,
            sections=section_details,
        )
