import { FullSection, FullTopicItem } from '@/types/journey';
import { JourneyProgress, SectionProgress } from '@/types/progress';

export type PhaseStatus = 'completed' | 'current' | 'upcoming';

export interface ProjectHighlight {
  topicId: number;
  sectionId: number;
  sectionTitle: string;
  title: string;
  description: string;
  isComplete: boolean;
  percentage: number;
  technologies: string[];
  deliverablesCount: number;
  requirementsCompleted: number;
  requirementsTotal: number;
}

/**
 * Resolve the effective completion percentage, preferring granular sub-item progress when available.
 */
export function getEffectivePercentage(
  progress: Pick<JourneyProgress | SectionProgress, 'percentage' | 'detailed_percentage'> | null | undefined
): number {
  if (!progress) return 0;
  const raw =
    typeof progress.detailed_percentage === 'number'
      ? progress.detailed_percentage
      : progress.percentage;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

/**
 * Determine ordered status ('completed' | 'current' | 'upcoming') for each phase in a journey.
 * The first non-completed phase with items (or first non-completed phase overall) becomes 'current'.
 */
export function classifyPhaseStatuses(
  sections: Pick<FullSection, 'id' | 'progress'>[]
): Record<number, PhaseStatus> {
  const result: Record<number, PhaseStatus> = {};
  let assignedCurrent = false;

  for (const sec of sections) {
    const isDone = sec.progress.is_complete && sec.progress.total_topics > 0;
    if (isDone) {
      result[sec.id] = 'completed';
    } else if (!assignedCurrent) {
      result[sec.id] = 'current';
      assignedCurrent = true;
    } else {
      result[sec.id] = 'upcoming';
    }
  }
  return result;
}

/**
 * Format concise item composition summary for a learning phase.
 */
export function formatPhaseMixLabel(
  modulesCount: number,
  projectsCount: number,
  totalTopics: number
): string {
  if (totalTopics === 0) return 'Empty phase';
  const parts: string[] = [];
  if (modulesCount > 0) {
    parts.push(`${modulesCount} ${modulesCount === 1 ? 'module' : 'modules'}`);
  }
  if (projectsCount > 0) {
    parts.push(`${projectsCount} ${projectsCount === 1 ? 'project' : 'projects'}`);
  }
  if (parts.length === 0) {
    return `${totalTopics} ${totalTopics === 1 ? 'topic' : 'topics'}`;
  }
  return parts.join(' / ');
}

/**
 * Extract ordered practical project highlights across all phases in a journey.
 */
export function extractProjectHighlights(sections: FullSection[]): ProjectHighlight[] {
  const highlights: ProjectHighlight[] = [];
  for (const sec of sections) {
    for (const item of sec.items) {
      if (item.item_type !== 'project') continue;
      const reqs = item.requirements || [];
      const deliverables = reqs.filter((r) => r.requirement_type === 'deliverable').length;
      const technologies = item.project_details?.technologies ?? [];
      highlights.push({
        topicId: item.id,
        sectionId: sec.id,
        sectionTitle: sec.title,
        title: item.title,
        description: item.project_details?.description || item.description || '',
        isComplete: item.progress.is_complete,
        percentage: Math.round(item.progress.percentage),
        technologies,
        deliverablesCount: deliverables || (item.project_details?.deliverables.length ?? 0),
        requirementsCompleted: item.progress.uses_child_items ? item.progress.completed_items : (item.is_completed ? 1 : 0),
        requirementsTotal: item.progress.uses_child_items ? item.progress.total_items : 1,
      });
    }
  }
  return highlights;
}

/**
 * Pick short summary sentence for a phase from why_it_matters or first item summary.
 */
export function getPhaseSummaryText(section: FullSection): string {
  if (section.why_it_matters && section.why_it_matters.trim()) {
    return section.why_it_matters.trim();
  }
  if (section.learning_objectives && section.learning_objectives.length > 0) {
    return section.learning_objectives[0];
  }
  const firstDescribed = section.items.find((it: FullTopicItem) => Boolean(it.description?.trim()));
  return firstDescribed?.description?.trim() ?? '';
}
