import type {
  LearningProfile,
  ProfileCategory,
  ProfileItem,
  ProfileItemStatus,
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
  | 'knowledge'
  | 'documents'
  | 'activity';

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
    id: 'education',
    label: 'Education & Certifications',
    shortLabel: 'Education',
    description: 'Degrees, diplomas, certifications, and formal academic coursework.',
    categories: ['education'],
    defaultAddCategory: 'education',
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
  {
    id: 'documents',
    label: 'Document Library',
    shortLabel: 'Documents',
    description: 'Upload resumes, project specs, or syllabi to extract and verify profile details.',
    categories: [],
    defaultAddCategory: 'skill',
  },
  {
    id: 'activity',
    label: 'Activity & Insights',
    shortLabel: 'Activity',
    description: 'Profile maintenance alerts, timeline balance, and important profile history.',
    categories: [],
    defaultAddCategory: 'skill',
  },
];

export const SECTION_BY_CATEGORY: Record<ProfileCategory, ProfileHubSectionId> = {
  skill: 'skills',
  technology: 'skills',
  experience: 'experience',
  project: 'projects',
  education: 'education',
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
  activeSectionId: ProfileHubSectionId = 'overview',
  documentCount = 0,
  activityBadgeCount = 0
): VisibleHubSection[] {
  const result: VisibleHubSection[] = [];

  for (const def of HUB_SECTIONS) {
    if (def.id === 'overview') {
      result.push({ ...def, count: confirmedItems.length });
      continue;
    }
    if (def.id === 'documents') {
      result.push({ ...def, count: documentCount });
      continue;
    }
    if (def.id === 'activity') {
      result.push({ ...def, count: activityBadgeCount });
      continue;
    }
    const count = getItemsForHubSection(confirmedItems, def.id).length;
    if (count > 0 || def.id === activeSectionId) {
      result.push({ ...def, count });
    }
  }

  return result;
}

export function canonicalProfileKey(name: string): string {
  const cleaned = name.trim().toLowerCase().replace(/[\s._-]+/g, '');
  const aliases: Record<string, string> = {
    csharp: 'c#',
    cpp: 'c++',
    fsharp: 'f#',
    nodejs: 'node',
    reactjs: 'react',
    vuejs: 'vue',
    angularjs: 'angular',
  };
  return aliases[cleaned] ?? cleaned;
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
    case 'education':
      return 'Education';
    case 'knowledge':
      return 'Knowledge';
    case 'goal':
      return 'Goal';
    default:
      return category;
  }
}

export function formatStatusLabel(status?: ProfileItemStatus | null): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'in_progress':
      return 'In Progress';
    case 'completed':
      return 'Completed';
    case 'paused':
      return 'Paused';
    default:
      return '';
  }
}

export function formatDateRangeLabel(item: ProfileItem): string {
  const start = item.start_date?.trim() || '';
  const end = item.is_current ? 'Present' : item.end_date?.trim() || '';
  const range = start && end ? `${start} - ${end}` : start || end;
  if (range && item.duration?.trim()) {
    return `${range} (${item.duration.trim()})`;
  }
  return range || item.duration?.trim() || '';
}

export type ProfileSortMode = 'recent' | 'name_asc' | 'proficiency' | 'current_first';
export type ProfileTimelineFilter = 'all' | 'current' | 'historical';

export interface ProfileFilterOptions {
  query?: string;
  level?: SkillLevel | 'all';
  categoryFilter?: ProfileCategory | 'all';
  currentOnly?: boolean;
  timeline?: ProfileTimelineFilter;
  sortBy?: ProfileSortMode;
}

export function isProfileItemCurrent(item: ProfileItem): boolean {
  if (item.status === 'completed' || item.status === 'paused') return false;
  if (item.is_current || item.status === 'active' || item.status === 'in_progress') {
    return true;
  }
  if (
    ['skill', 'technology', 'language', 'knowledge'].includes(item.category) &&
    !item.end_date
  ) {
    return true;
  }
  if (item.category === 'goal' && !item.status) {
    return true;
  }
  return false;
}

export function filterAndSortProfileItems(
  items: ProfileItem[],
  options: ProfileFilterOptions = {}
): ProfileItem[] {
  const cleanQuery = (options.query || '').trim().toLowerCase();
  const levelFilter = options.level && options.level !== 'all' ? options.level : null;
  const catFilter =
    options.categoryFilter && options.categoryFilter !== 'all'
      ? options.categoryFilter
      : null;
  const timelineFilter: ProfileTimelineFilter = options.timeline
    ? options.timeline
    : options.currentOnly
      ? 'current'
      : 'all';
  const sortBy = options.sortBy || 'recent';

  const filtered = items.filter((item) => {
    if (catFilter && item.category !== catFilter) return false;
    if (levelFilter && item.level !== levelFilter) return false;
    if (timelineFilter === 'current' && !isProfileItemCurrent(item)) {
      return false;
    }
    if (timelineFilter === 'historical' && isProfileItemCurrent(item)) {
      return false;
    }
    if (cleanQuery) {
      const haystack = [
        item.name,
        item.organization || '',
        item.role || '',
        item.description || '',
        item.duration || '',
        ...(item.tools_used || []),
        ...(item.highlights || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(cleanQuery)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'name_asc') {
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'proficiency') {
      const rankA = a.level ? (LEVEL_RANK[a.level] ?? 0) : 0;
      const rankB = b.level ? (LEVEL_RANK[b.level] ?? 0) : 0;
      if (rankB !== rankA) return rankB - rankA;
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'current_first') {
      const curA = a.is_current || a.status === 'active' ? 1 : 0;
      const curB = b.is_current || b.status === 'active' ? 1 : 0;
      if (curB !== curA) return curB - curA;
    }
    const timeA = Date.parse(a.updated_at || a.created_at) || 0;
    const timeB = Date.parse(b.updated_at || b.created_at) || 0;
    if (timeB !== timeA) return timeB - timeA;
    return a.name.localeCompare(b.name);
  });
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

/**
 * Derive a clean human-readable display name from an explicit name or email local-part,
 * avoiding raw email addresses as primary headings.
 */
export function formatProfileDisplayName(
  email?: string | null,
  explicitName?: string | null
): string {
  const cleanedExplicit = explicitName?.trim();
  if (cleanedExplicit) return cleanedExplicit;

  const cleanedEmail = email?.trim();
  if (!cleanedEmail) return 'Developer Profile';

  const localPart = cleanedEmail.split('@')[0]?.trim() || '';
  if (!localPart) return 'Developer Profile';

  const tokens = localPart
    .split(/[._-]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length === 0) return 'Developer Profile';

  return tokens
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
