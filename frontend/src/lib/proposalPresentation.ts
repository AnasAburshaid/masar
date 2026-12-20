import type { ActionProposal, ProposedAction } from '@/types/action';

export interface ParsedTopic {
  title: string;
  actionIndex: number;
  notes: string[];
}

export interface ParsedSection {
  title: string;
  actionIndex: number;
  topics: ParsedTopic[];
}

export interface ParsedJourneyProposal {
  journeyTitle: string;
  journeyDescription: string;
  duration?: string;
  sections: ParsedSection[];
  totalTopics: number;
  totalNotes: number;
  createdJourneyId?: number;
}

const TOOL_HUMAN_LABELS: Record<string, string> = {
  create_journey: 'Create learning roadmap',
  generate_journey_from_document: 'Generate roadmap from document',
  update_journey: 'Update learning roadmap',
  delete_journey: 'Delete learning roadmap',
  create_section: 'Add learning phase',
  update_section: 'Update learning phase',
  delete_section: 'Delete learning phase',
  create_topic: 'Add learning topic',
  update_topic: 'Update learning topic',
  complete_topic: 'Mark topic completed',
  pending_topic: 'Reopen topic',
  delete_topic: 'Delete learning topic',
  create_note: 'Attach study note',
  update_note: 'Update study note',
  delete_note: 'Delete study note',
  add_profile_item: 'Add profile record',
  update_profile_item: 'Update profile record',
  confirm_profile_item: 'Confirm profile record',
  delete_profile_item: 'Remove profile record',
  update_profile_bio: 'Update profile summary',
  extract_profile_from_document: 'Extract profile suggestions',
  get_profile: 'Read profile summary',
};

export function formatProposalToolLabel(tool: string): string {
  const mapped = TOOL_HUMAN_LABELS[tool];
  if (mapped) return mapped;
  return tool
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function extractAffectedTargets(actions: ProposedAction[]): string[] {
  const targets = new Set<string>();
  for (const act of actions) {
    const p = act.parameters ?? {};
    const title = typeof p.title === 'string' ? p.title.trim() : '';
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    const category = typeof p.category === 'string' ? p.category.trim() : '';

    if (act.tool.includes('journey') && title) {
      targets.add(`Journey: ${title}`);
    } else if (act.tool.includes('section') && title) {
      targets.add(`Phase: ${title}`);
    } else if (act.tool.includes('topic') && title) {
      targets.add(`Topic: ${title}`);
    } else if (act.tool.includes('profile') && name) {
      targets.add(category ? `${category}: ${name}` : `Profile: ${name}`);
    } else if (act.tool === 'update_profile_bio') {
      targets.add('Knowledge Profile Summary');
    } else if (act.tool.includes('document') && p.document_id !== undefined) {
      targets.add(`Document #${String(p.document_id)}`);
    }
  }
  return Array.from(targets).slice(0, 6);
}

export function getProposalOutcomeSummary(proposal: ActionProposal): {
  isPartial: boolean;
  succeededCount: number;
  failedCount: number;
} {
  const succeededCount = proposal.results.filter((r) => r.status === 'success').length;
  const failedCount = proposal.results.filter((r) => r.status === 'failure').length;
  return {
    isPartial: succeededCount > 0 && failedCount > 0,
    succeededCount,
    failedCount,
  };
}

export function parseJourneyPlan(
  actions: ProposedAction[],
  proposal: Pick<ActionProposal, 'title' | 'status' | 'results'>
): ParsedJourneyProposal | null {
  const journeyAction = actions.find(
    (a) => a.tool === 'create_journey' || a.tool === 'generate_journey_from_document'
  );
  if (!journeyAction) return null;

  const isDocGeneration = journeyAction.tool === 'generate_journey_from_document';
  const docId = journeyAction.parameters.document_id;
  const extraInstr =
    typeof journeyAction.parameters.extra_instructions === 'string'
      ? journeyAction.parameters.extra_instructions.trim()
      : '';
  const journeyTitle =
    (journeyAction.parameters.title as string) ||
    proposal.title ||
    'New Learning Journey';
  const journeyDescription = isDocGeneration
    ? extraInstr ||
      `Generate complete structured roadmap from attached document${docId ? ` #${String(docId)}` : ''}.`
    : (journeyAction.parameters.description as string) || '';

  const rawDuration =
    journeyAction.parameters.estimated_duration || journeyAction.parameters.duration;
  const duration =
    typeof rawDuration === 'string' && rawDuration.trim() ? rawDuration.trim() : undefined;

  const sections: ParsedSection[] = [];
  let currentSection: ParsedSection | null = null;
  let currentTopic: ParsedTopic | null = null;
  let totalTopics = 0;
  let totalNotes = 0;

  const nestedSections = Array.isArray(journeyAction.parameters.preview_sections)
    ? journeyAction.parameters.preview_sections
    : journeyAction.parameters.sections;

  if (Array.isArray(nestedSections)) {
    nestedSections.forEach((rawSec, sIdx) => {
      if (!rawSec || typeof rawSec !== 'object') return;
      const secObj = rawSec as Record<string, unknown>;
      const parsedSec: ParsedSection = {
        title: (typeof secObj.title === 'string' && secObj.title) || `Phase ${sIdx + 1}`,
        actionIndex: 0,
        topics: [],
      };
      const rawTopics = secObj.topics;
      if (Array.isArray(rawTopics)) {
        rawTopics.forEach((rawTop) => {
          if (typeof rawTop === 'string' && rawTop.trim()) {
            totalTopics++;
            parsedSec.topics.push({
              title: rawTop.trim(),
              actionIndex: 0,
              notes: [],
            });
          } else if (rawTop && typeof rawTop === 'object') {
            const topObj = rawTop as Record<string, unknown>;
            const topTitle = typeof topObj.title === 'string' ? topObj.title.trim() : '';
            if (!topTitle) return;
            totalTopics++;
            const notes: string[] = [];
            if (typeof topObj.note === 'string' && topObj.note.trim()) {
              notes.push(topObj.note.trim());
              totalNotes++;
            }
            if (Array.isArray(topObj.notes)) {
              topObj.notes.forEach((n) => {
                if (typeof n === 'string' && n.trim()) {
                  notes.push(n.trim());
                  totalNotes++;
                }
              });
            }
            parsedSec.topics.push({
              title: topTitle,
              actionIndex: 0,
              notes,
            });
          }
        });
      }
      sections.push(parsedSec);
    });
  }

  actions.forEach((act, idx) => {
    if (act.tool === 'create_section') {
      currentSection = {
        title: (act.parameters.title as string) || `Phase ${sections.length + 1}`,
        actionIndex: idx,
        topics: [],
      };
      sections.push(currentSection);
      currentTopic = null;
    } else if (act.tool === 'create_topic') {
      totalTopics++;
      currentTopic = {
        title: (act.parameters.title as string) || 'Untitled Topic',
        actionIndex: idx,
        notes: [],
      };
      if (currentSection) {
        currentSection.topics.push(currentTopic);
      } else {
        const defaultSec: ParsedSection = {
          title: 'Core Curriculum',
          actionIndex: idx,
          topics: [currentTopic],
        };
        sections.push(defaultSec);
        currentSection = defaultSec;
      }
    } else if (act.tool === 'create_note') {
      totalNotes++;
      const noteContent = (act.parameters.content as string) || '';
      if (currentTopic) {
        currentTopic.notes.push(noteContent);
      }
    }
  });

  let createdJourneyId: number | undefined;
  if (proposal.status === 'executed' && proposal.results.length > 0) {
    const journeyResult = proposal.results.find(
      (r) =>
        (r.tool === 'create_journey' || r.tool === 'generate_journey_from_document') &&
        r.status === 'success'
    );
    const data = journeyResult?.data as Record<string, unknown> | undefined;
    if (data) {
      const nestedJourney = data.journey as Record<string, unknown> | undefined;
      if (nestedJourney && typeof nestedJourney.id === 'number') {
        createdJourneyId = nestedJourney.id;
      } else if (typeof data.id === 'number') {
        createdJourneyId = data.id;
      }

      if (sections.length === 0 && Array.isArray(data.sections)) {
        (data.sections as Array<Record<string, unknown>>).forEach((rawSec, sIdx) => {
          const parsedSec: ParsedSection = {
            title: (typeof rawSec.title === 'string' && rawSec.title) || `Phase ${sIdx + 1}`,
            actionIndex: 0,
            topics: [],
          };
          if (Array.isArray(rawSec.topics)) {
            (rawSec.topics as Array<Record<string, unknown>>).forEach((rawTop) => {
              const tTitle = typeof rawTop.title === 'string' ? rawTop.title.trim() : '';
              if (!tTitle) return;
              totalTopics++;
              parsedSec.topics.push({
                title: tTitle,
                actionIndex: 0,
                notes: [],
              });
            });
          }
          sections.push(parsedSec);
        });
      }
    }
  }

  return {
    journeyTitle,
    journeyDescription,
    duration,
    sections,
    totalTopics,
    totalNotes,
    createdJourneyId,
  };
}
