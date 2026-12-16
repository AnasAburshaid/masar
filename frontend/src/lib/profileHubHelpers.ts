import type {
  LearningProfile,
  ProfileCategory,
  ProfileItem,
  SkillLevel,
} from '../types/profile';

export type ProfileHubSectionId =
  | 'overview'
  | 'skills'
  | 'experience'
  | 'projects'
  | 'education'
  | 'languages'
  | 'goals'
  | 'knowledge';

export interface ProfileHubSectionDef {
  id: ProfileHubSectionId;
  label: string;
  shortLabel: string;
  description: string;
  categories: ProfileCategory[];
  defaultAddCategory: ProfileCategory;
}

export const HUB_SECTIONS: ProfileHubSectionDef[] = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    description: 'At-a-glance summary of your background, goals, and key strengths.',
    categories: [],
    defaultAddCategory: 'skill',
  },
  {
    id: 'skills',
    label: 'Skills & Technologies',
    shortLabel: 'Skills & Tech',
    description: 'Core technical skills, frameworks, platforms, and tooling.',
    categories: ['skill', 'technology'],
    defaultAddCategory: 'skill',
  },
  {
    id: 'experience',
    label: 'Experience',
    shortLabel: 'Experience',
    description: 'Work history, internships, roles, and practical responsibilities.',
    categories: ['experience'],
    defaultAddCategory: 'experience',
  },
  {
    id: 'projects',
    label: 'Projects',
    shortLabel: 'Projects',
    description: 'Built systems, portfolios, engineering deliverables, and tools applied.',
    categories: ['project'],
    defaultAddCategory: 'project',
  },
  {
    id: 'languages',
    label: 'Languages',
    shortLabel: 'Languages',
    description: 'Programming and spoken languages in your profile.',
    categories: ['language'],
    defaultAddCategory: 'language',
  },
  {
    id: 'goals',
    label: 'Goals & Interests',
    shortLabel: 'Goals',
    description: 'Learning targets, career direction, and upcoming focus areas.',
    categories: ['goal'],
    defaultAddCategory: 'goal',
  },
  {
    id: 'knowledge',
    label: 'Knowledge & Other',
    shortLabel: 'Knowledge',
    description: 'Domain concepts, CS foundations, and supporting notes.',
    categories: ['knowledge'],
    defaultAddCategory: 'knowledge',
  },
];

export const SECTION_BY_CATEGORY: Record<ProfileCategory, ProfileHubSectionId> = {
  skill: 'skills',
  technology: 'skills',
  experience: 'experience',
  project: 'projects',
  language: 'languages',
  goal: 'goals',
  knowledge: 'knowledge',
};

const LEVEL_RANK: Record<SkillLevel, number> = {
  expert: 4,
  advanced: 3,
  intermediate: 2,
  beginner: 1,
};

export interface ProfileAttentionItem {
  id: string;
  label: string;
  actionLabel: string;
  actionType: 'review' | 'bio' | 'add_skill' | 'add_project' | 'add_goal';
}

export interface ProfileCompletenessSummary {
  score: number;
  completedChecks: number;
  totalChecks: number;
  attentionItems: ProfileAttentionItem[];
}

export function getItemsForHubSection(
  items: ProfileItem[],
  sectionId: ProfileHubSectionId
): ProfileItem[] {
  if (sectionId === 'overview') return items;
  const def = HUB_SECTIONS.find((s) => s.id === sectionId);
  if (!def || def.categories.length === 0) return [];
  const allowed = new Set<ProfileCategory>(def.categories);
  return items.filter((item) => allowed.has(item.category));
}

export interface VisibleHubSection extends ProfileHubSectionDef {
  count: number;
}

/**
 * Return Overview plus only the category sections that contain data
 * (or the currently active section if the user explicitly navigated there).
 */
export function getVisibleHubSections(
  confirmedItems: ProfileItem[],
  activeSectionId: ProfileHubSectionId = 'overview'
): VisibleHubSection[] {
  const result: VisibleHubSection[] = [];

  for (const def of HUB_SECTIONS) {
    if (def.id === 'overview') {
      result.push({ ...def, count: confirmedItems.length });
      continue;
    }
    const count = getItemsForHubSection(confirmedItems, def.id).length;
    if (count > 0 || def.id === activeSectionId) {
      result.push({ ...def, count });
    }
  }

  return result;
}

export function getTopSkillsHighlight(
  confirmedItems: ProfileItem[],
  limit = 10
): ProfileItem[] {
  const skillItems = getItemsForHubSection(confirmedItems, 'skills');
  return [...skillItems]
    .sort((a, b) => {
      const rankA = a.level ? (LEVEL_RANK[a.level] ?? 0) : 0;
      const rankB = b.level ? (LEVEL_RANK[b.level] ?? 0) : 0;
      if (rankB !== rankA) return rankB - rankA;
      return a.name.localeCompare(b.name);
    })
    .slice(0, limit);
}

export function getRecentProfileActivity(
  items: ProfileItem[],
  limit = 5
): ProfileItem[] {
  return [...items]
    .sort((a, b) => {
      const timeA = Date.parse(a.updated_at || a.created_at) || 0;
      const timeB = Date.parse(b.updated_at || b.created_at) || 0;
      return timeB - timeA;
    })
    .slice(0, limit);
}

export function computeProfileCompleteness(
  profile: LearningProfile | null
): ProfileCompletenessSummary {
  if (!profile) {
    return {
      score: 0,
      completedChecks: 0,
      totalChecks: 5,
      attentionItems: [],
    };
  }

  const confirmed = profile.confirmed_items;
  const inferred = profile.inferred_items;
  const hasBio = Boolean(profile.bio && profile.bio.trim().length > 0);
  const hasSkills = confirmed.some(
    (i) => i.category === 'skill' || i.category === 'technology'
  );
  const hasExperienceOrProject = confirmed.some(
    (i) => i.category === 'experience' || i.category === 'project'
  );
  const hasGoals = confirmed.some((i) => i.category === 'goal');
  const hasBreadth = confirmed.some(
    (i) => i.category === 'language' || i.category === 'knowledge'
  );

  const checks = [
    hasBio,
    hasSkills,
    hasExperienceOrProject,
    hasGoals,
    hasBreadth,
  ];
  const completedChecks = checks.filter(Boolean).length;
  const score = Math.round((completedChecks / checks.length) * 100);

  const attentionItems: ProfileAttentionItem[] = [];
  if (inferred.length > 0) {
    attentionItems.push({
      id: 'review',
      label: `${inferred.length} AI-extracted ${inferred.length === 1 ? 'item is' : 'items are'} waiting for confirmation.`,
      actionLabel: 'Review items',
      actionType: 'review',
    });
  }
  if (!hasBio) {
    attentionItems.push({
      id: 'bio',
      label: 'Add a short professional summary so recommendations match your role.',
      actionLabel: 'Add summary',
      actionType: 'bio',
    });
  }
  if (!hasGoals) {
    attentionItems.push({
      id: 'goal',
      label: 'Add a career or learning goal to focus roadmap suggestions.',
      actionLabel: 'Add goal',
      actionType: 'add_goal',
    });
  }
  if (!hasExperienceOrProject) {
    attentionItems.push({
      id: 'project',
      label: 'Add an experience entry or project to showcase applied skills.',
      actionLabel: 'Add project',
      actionType: 'add_project',
    });
  }
  if (!hasSkills) {
    attentionItems.push({
      id: 'skill',
      label: 'Add your core technical skills and proficiency levels.',
      actionLabel: 'Add skill',
      actionType: 'add_skill',
    });
  }

  return {
    score,
    completedChecks,
    totalChecks: checks.length,
    attentionItems: attentionItems.slice(0, 3),
  };
}

export function formatCategoryLabel(category: ProfileCategory): string {
  switch (category) {
    case 'skill':
      return 'Skill';
    case 'technology':
      return 'Technology';
    case 'language':
      return 'Language';
    case 'experience':
      return 'Experience';
    case 'project':
      return 'Project';
    case 'knowledge':
      return 'Knowledge';
    case 'goal':
      return 'Goal';
    default:
      return category;
  }
}

export function formatRelativeDateLabel(isoString?: string | null): string {
  if (!isoString) return 'Recently';
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) return 'Recently';
  return new Date(parsed).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
