import { FullJourney, Journey } from '@/types/journey';
import { JourneyProgress } from '@/types/progress';
import { AdaptiveLearningSummary, RecommendationType } from '@/types/recommendation';

export type JourneyStatusCategory = 'completed' | 'in_progress' | 'not_started';
export type JourneyFilter = 'all' | JourneyStatusCategory;

export function getJourneyStatusCategory(progress?: JourneyProgress): JourneyStatusCategory {
  if (!progress || progress.total_topics === 0) {
    return progress && progress.is_complete ? 'completed' : 'not_started';
  }
  if (progress.is_complete || progress.completed_topics >= progress.total_topics) {
    return 'completed';
  }
  if (progress.completed_topics > 0) {
    return 'in_progress';
  }
  return 'not_started';
}

const STATUS_PRIORITY: Record<JourneyStatusCategory, number> = {
  in_progress: 0,
  not_started: 1,
  completed: 2,
};

/**
 * Sort journeys for dashboard visibility: active ("in_progress") first, then
 * unstarted, then completed — preserving higher completion % within active items.
 */
export function sortJourneysForDashboard(
  journeys: Journey[],
  progressMap: Record<number, JourneyProgress>
): Journey[] {
  return [...journeys].sort((a, b) => {
    const progA = progressMap[a.id];
    const progB = progressMap[b.id];
    const catA = getJourneyStatusCategory(progA);
    const catB = getJourneyStatusCategory(progB);

    const priorityDiff = STATUS_PRIORITY[catA] - STATUS_PRIORITY[catB];
    if (priorityDiff !== 0) return priorityDiff;

    const pctDiff = (progB?.percentage ?? 0) - (progA?.percentage ?? 0);
    if (pctDiff !== 0) return pctDiff;

    const tsB = Date.parse(b.updated_at || b.created_at || '') || 0;
    const tsA = Date.parse(a.updated_at || a.created_at || '') || 0;
    if (tsB !== tsA) return tsB - tsA;
    return b.id - a.id;
  });
}

export function filterJourneysByStatus(
  journeys: Journey[],
  progressMap: Record<number, JourneyProgress>,
  filter: JourneyFilter
): Journey[] {
  if (filter === 'all') return journeys;
  return journeys.filter((j) => getJourneyStatusCategory(progressMap[j.id]) === filter);
}

/**
 * Pick the highest-priority journey to surface in the "Continue Learning" spotlight.
 */
export function pickSpotlightJourney(
  sortedJourneys: Journey[],
  progressMap: Record<number, JourneyProgress>
): Journey | null {
  if (sortedJourneys.length === 0) return null;
  const active = sortedJourneys.find(
    (j) => getJourneyStatusCategory(progressMap[j.id]) === 'in_progress'
  );
  if (active) return active;

  const queued = sortedJourneys.find(
    (j) => getJourneyStatusCategory(progressMap[j.id]) === 'not_started'
  );
  return queued || sortedJourneys[0];
}

const RECOMMENDATION_LABELS: Record<RecommendationType, string> = {
  next_topic: 'Next topic',
  knowledge_gap: 'Assessment',
  review_refresher: 'Revision',
  prerequisite: 'Profile',
  journey_update: 'Roadmap',
};

export function formatRecommendationType(type: RecommendationType | string): string {
  if (type in RECOMMENDATION_LABELS) {
    return RECOMMENDATION_LABELS[type as RecommendationType];
  }
  return type
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export interface NextLearningStep {
  journeyId: number;
  journeyTitle: string;
  sectionId?: number;
  sectionTitle?: string;
  itemId?: number;
  itemTitle?: string;
  itemType?: 'topic' | 'module' | 'project';
  href: string;
}

/**
 * Determine the exact next phase and incomplete item to resume within the spotlight journey.
 */
export function getNextLearningStep(
  spotlight: Journey,
  fullJourney?: FullJourney | null
): NextLearningStep {
  const fallback: NextLearningStep = {
    journeyId: spotlight.id,
    journeyTitle: spotlight.title,
    href: `/journeys/${spotlight.id}`,
  };
  if (!fullJourney || !fullJourney.sections || fullJourney.sections.length === 0) {
    return fallback;
  }

  const orderedSections = [...fullJourney.sections].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id
  );

  for (const sec of orderedSections) {
    const orderedItems = [...(sec.items || [])].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id
    );
    const nextItem = orderedItems.find((item) => !item.is_completed);
    if (nextItem) {
      return {
        journeyId: spotlight.id,
        journeyTitle: spotlight.title,
        sectionId: sec.id,
        sectionTitle: sec.title,
        itemId: nextItem.id,
        itemTitle: nextItem.title,
        itemType: nextItem.item_type ?? 'topic',
        href: `/journeys/${spotlight.id}/phases/${sec.id}?item=${nextItem.id}`,
      };
    }
  }

  const firstSec = orderedSections[0];
  return {
    journeyId: spotlight.id,
    journeyTitle: spotlight.title,
    sectionId: firstSec.id,
    sectionTitle: firstSec.title,
    href: `/journeys/${spotlight.id}/phases/${firstSec.id}`,
  };
}

export interface RecentLearningEvent {
  id: string;
  title: string;
  context: string;
  href: string;
  timestamp: string;
  kind: 'completed_item' | 'journey_activity';
}

/**
 * Extract recent real learning activity from completed/updated items and journeys without inventing synthetic metrics.
 */
export function deriveRecentLearningActivity(
  journeys: Journey[],
  fullJourney?: FullJourney | null,
  limit = 5
): RecentLearningEvent[] {
  const events: Array<RecentLearningEvent & { tsMs: number }> = [];

  if (fullJourney) {
    for (const sec of fullJourney.sections || []) {
      for (const item of sec.items || []) {
        const ts = item.updated_at || item.created_at;
        if (item.is_completed && ts) {
          const tsMs = Date.parse(ts) || 0;
          if (tsMs > 0) {
            events.push({
              id: `item-${item.id}`,
              title: item.title,
              context: `Completed in ${sec.title}`,
              href: `/journeys/${fullJourney.id}/phases/${sec.id}?item=${item.id}`,
              timestamp: ts,
              kind: 'completed_item',
              tsMs,
            });
          }
        }
      }
    }
  }

  for (const j of journeys) {
    const ts = j.updated_at || j.created_at;
    if (!ts) continue;
    const tsMs = Date.parse(ts) || 0;
    if (tsMs > 0) {
      events.push({
        id: `journey-${j.id}`,
        title: j.title,
        context: j.updated_at ? 'Roadmap updated' : 'Roadmap created',
        href: `/journeys/${j.id}`,
        timestamp: ts,
        kind: 'journey_activity',
        tsMs,
      });
    }
  }

  events.sort((a, b) => b.tsMs - a.tsMs);
  return events.slice(0, limit).map((e) => ({
    id: e.id,
    title: e.title,
    context: e.context,
    href: e.href,
    timestamp: e.timestamp,
    kind: e.kind,
  }));
}

export type DashboardRecommendationCategory =
  | 'assessment'
  | 'revision'
  | 'next_topic'
  | 'roadmap';

export interface UpNextActionItem {
  id: string;
  category: DashboardRecommendationCategory;
  categoryLabel: string;
  priorityRank: 1 | 2 | 3;
  priorityLabel: 'Up next' | 'High priority' | 'Suggested';
  badgeVariant: 'brand' | 'warning' | 'info' | 'neutral';
  title: string;
  subtitle?: string;
  ctaLabel: string;
  href: string;
}

function isRedundantNextTopicReason(reason?: string): boolean {
  if (!reason) return true;
  const trimmed = reason.trim();
  if (!trimmed) return true;
  return trimmed.startsWith('This is the immediate next incomplete topic in section');
}

/**
 * Build a deduplicated recommendation list that removes duplicates of the primary
 * Continue Learning item, suppresses generic boilerplate reasons, and clearly
 * distinguishes Assessment, Revision, and Next Topic actions.
 */
export function buildUpNextActions(
  nextStep: NextLearningStep | null,
  adaptiveSummary: AdaptiveLearningSummary | null,
  limit = 4
): UpNextActionItem[] {
  if (!adaptiveSummary) return [];

  const items: UpNextActionItem[] = [];
  const seenKeys = new Set<string>();

  const primaryItemTitle = nextStep?.itemTitle?.trim().toLowerCase() ?? '';
  const primaryJourneyId = nextStep?.journeyId;
  const primaryItemId = nextStep?.itemId;
  const primarySectionHref =
    nextStep?.journeyId && nextStep?.sectionId
      ? `/journeys/${nextStep.journeyId}/phases/${nextStep.sectionId}`
      : null;

  // 1. Knowledge gaps -> Assessment recommendations
  for (const gap of adaptiveSummary.knowledge_gaps || []) {
    if (items.length >= limit) break;
    const key = `gap-${gap.topic_name.trim().toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const href = gap.related_journey_id
      ? `/assessments?journeyId=${gap.related_journey_id}`
      : '/assessments';

    items.push({
      id: `gap-${gap.related_journey_id ?? 'general'}-${gap.topic_name}`,
      category: 'assessment',
      categoryLabel: 'Assessment',
      priorityRank: 1,
      priorityLabel: 'High priority',
      badgeVariant: 'warning',
      title: `Verify ${gap.topic_name}`,
      subtitle: gap.remedy || gap.description || undefined,
      ctaLabel: 'Take assessment',
      href,
    });
  }

  // 2. Backend adaptive recommendations (excluding primary Continue Learning duplicate)
  for (const rec of adaptiveSummary.recommendations || []) {
    if (items.length >= limit) break;

    const payloadTopicId =
      typeof rec.action_payload?.topic_id === 'number'
        ? rec.action_payload.topic_id
        : undefined;
    const payloadTitle =
      typeof rec.action_payload?.title === 'string'
        ? rec.action_payload.title.trim().toLowerCase()
        : '';

    const duplicatesPrimaryNextTopic =
      rec.recommendation_type === 'next_topic' &&
      ((primaryItemId !== undefined && payloadTopicId === primaryItemId) ||
        (primaryItemTitle !== '' && payloadTitle === primaryItemTitle) ||
        (primaryJourneyId !== undefined &&
          rec.journey_id === primaryJourneyId &&
          rec.section_id === nextStep?.sectionId));

    if (duplicatesPrimaryNextTopic) continue;

    let category: DashboardRecommendationCategory = 'roadmap';
    let badgeVariant: UpNextActionItem['badgeVariant'] = 'neutral';
    let ctaLabel = formatRecommendationType(rec.recommendation_type);
    let href = '/journeys';

    if (rec.recommendation_type === 'knowledge_gap') {
      category = 'assessment';
      badgeVariant = 'warning';
      ctaLabel = 'Take assessment';
      href = payloadTopicId
        ? `/topics/${payloadTopicId}/assessment`
        : '/assessments';
    } else if (rec.recommendation_type === 'review_refresher') {
      category = 'revision';
      badgeVariant = 'info';
      ctaLabel = 'Review topic';
      href =
        rec.journey_id && rec.section_id && payloadTopicId
          ? `/journeys/${rec.journey_id}/phases/${rec.section_id}?item=${payloadTopicId}`
          : rec.journey_id && rec.section_id
            ? `/journeys/${rec.journey_id}/phases/${rec.section_id}`
            : '/revision';
    } else if (rec.recommendation_type === 'next_topic') {
      category = 'next_topic';
      badgeVariant = 'brand';
      ctaLabel = 'Open topic';
      href =
        rec.journey_id && rec.section_id && payloadTopicId
          ? `/journeys/${rec.journey_id}/phases/${rec.section_id}?item=${payloadTopicId}`
          : rec.journey_id && rec.section_id
            ? `/journeys/${rec.journey_id}/phases/${rec.section_id}`
            : rec.journey_id
              ? `/journeys/${rec.journey_id}`
              : '/journeys';
    } else if (rec.recommendation_type === 'prerequisite') {
      category = 'roadmap';
      badgeVariant = 'neutral';
      ctaLabel = 'Review profile';
      href = '/profile';
    } else {
      category = 'roadmap';
      badgeVariant = 'neutral';
      ctaLabel = 'Plan in AI Mentor';
      href = rec.journey_id ? `/journeys/${rec.journey_id}` : '/chat';
    }

    if (href === nextStep?.href || (primarySectionHref && href === primarySectionHref && category === 'next_topic')) {
      continue;
    }

    const dedupeKey = `${category}-${rec.title.trim().toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    items.push({
      id: `rec-${rec.recommendation_type}-${rec.title}`,
      category,
      categoryLabel: formatRecommendationType(rec.recommendation_type),
      priorityRank: (items.length === 0 ? 1 : 2) as 1 | 2 | 3,
      priorityLabel: rec.recommendation_type === 'review_refresher' ? 'High priority' : 'Suggested',
      badgeVariant,
      title: rec.title,
      subtitle: isRedundantNextTopicReason(rec.reason) ? undefined : rec.reason,
      ctaLabel,
      href,
    });
  }

  return items.slice(0, limit);
}
