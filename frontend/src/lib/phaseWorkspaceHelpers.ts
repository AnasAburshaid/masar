import {
  FullSection,
  FullTopicItem,
  LearningObjective,
  ProjectRequirement,
} from '@/types/journey';

/**
 * Pick the active item inside a phase workspace from a requested query itemId or default to first incomplete / first item.
 */
export function selectActivePhaseItem(
  items: FullTopicItem[],
  requestedItemId: number | null
): FullTopicItem | null {
  if (items.length === 0) return null;
  if (requestedItemId !== null && Number.isFinite(requestedItemId)) {
    const matched = items.find((item) => item.id === requestedItemId);
    if (matched) return matched;
  }
  return items.find((item) => !item.is_completed) ?? items[0];
}

/**
 * Partition project requirements cleanly into functional requirements and deliverables, preserving order.
 */
export function splitProjectRequirements(requirements: ProjectRequirement[]): {
  requirements: ProjectRequirement[];
  deliverables: ProjectRequirement[];
} {
  const sorted = [...requirements].sort((a, b) => a.order - b.order || a.id - b.id);
  return {
    requirements: sorted.filter((r) => r.requirement_type !== 'deliverable'),
    deliverables: sorted.filter((r) => r.requirement_type === 'deliverable'),
  };
}

/**
 * Sort learning objectives by explicit order then ID.
 */
export function sortObjectives(objectives: LearningObjective[]): LearningObjective[] {
  return [...objectives].sort((a, b) => a.order - b.order || a.id - b.id);
}

/**
 * Resolve previous and next ordered sections for seamless phase-to-phase navigation.
 */
export function getAdjacentPhases(
  sections: Pick<FullSection, 'id' | 'title'>[],
  currentSectionId: number
): {
  currentIndex: number;
  previous: Pick<FullSection, 'id' | 'title'> | null;
  next: Pick<FullSection, 'id' | 'title'> | null;
} {
  const idx = sections.findIndex((s) => s.id === currentSectionId);
  if (idx === -1) {
    return { currentIndex: -1, previous: null, next: null };
  }
  return {
    currentIndex: idx,
    previous: idx > 0 ? sections[idx - 1] : null,
    next: idx < sections.length - 1 ? sections[idx + 1] : null,
  };
}

/**
 * Resolve requested topic/project item ID from either `?itemId=` or `?item=` query params.
 */
export function resolveRequestedItemId(params: {
  get(key: string): string | null;
}): number | null {
  const raw = params.get('itemId') ?? params.get('item');
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Resolve previous and next ordered topics/projects inside a phase for focused study navigation.
 */
export function getAdjacentTopics(
  items: Pick<FullTopicItem, 'id' | 'title' | 'item_type'>[],
  currentItemId: number | null
): {
  currentIndex: number;
  previous: Pick<FullTopicItem, 'id' | 'title' | 'item_type'> | null;
  next: Pick<FullTopicItem, 'id' | 'title' | 'item_type'> | null;
} {
  if (currentItemId === null) {
    return { currentIndex: -1, previous: null, next: null };
  }
  const idx = items.findIndex((item) => item.id === currentItemId);
  if (idx === -1) {
    return { currentIndex: -1, previous: null, next: null };
  }
  return {
    currentIndex: idx,
    previous: idx > 0 ? items[idx - 1] : null,
    next: idx < items.length - 1 ? items[idx + 1] : null,
  };
}
