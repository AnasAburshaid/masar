'use client';

import React from 'react';
import {
  BookOpen,
  Briefcase,
  ChevronDown,
  Clock,
  Code2,
  FileText,
  FolderGit2,
  GraduationCap,
  Languages,
  LayoutGrid,
  Target,
} from 'lucide-react';
import {
  HUB_SECTIONS,
  type ProfileHubSectionId,
  type VisibleHubSection,
} from '@/lib/profileHubHelpers';
import {
  Button,
  DropdownMenu,
  DropdownMenuItem,
} from '@/components/ui';

interface ProfileHubNavProps {
  sections: VisibleHubSection[];
  activeSection: ProfileHubSectionId;
  onSelectSection: (sectionId: ProfileHubSectionId) => void;
}

const PRIMARY_TAB_IDS = new Set<ProfileHubSectionId>([
  'overview',
  'skills',
  'experience',
  'projects',
  'documents',
  'activity',
]);

function SectionIcon({ id }: { id: ProfileHubSectionId }) {
  const cls = 'w-3.5 h-3.5 shrink-0';
  switch (id) {
    case 'overview':
      return <LayoutGrid className={cls} strokeWidth={1.75} aria-hidden="true" />;
    case 'skills':
      return <Code2 className={cls} strokeWidth={1.75} aria-hidden="true" />;
    case 'experience':
      return <Briefcase className={cls} strokeWidth={1.75} aria-hidden="true" />;
    case 'projects':
      return <FolderGit2 className={cls} strokeWidth={1.75} aria-hidden="true" />;
    case 'education':
      return <GraduationCap className={cls} strokeWidth={1.75} aria-hidden="true" />;
    case 'languages':
      return <Languages className={cls} strokeWidth={1.75} aria-hidden="true" />;
    case 'goals':
      return <Target className={cls} strokeWidth={1.75} aria-hidden="true" />;
    case 'knowledge':
      return <BookOpen className={cls} strokeWidth={1.75} aria-hidden="true" />;
    case 'documents':
      return <FileText className={cls} strokeWidth={1.75} aria-hidden="true" />;
    case 'activity':
      return <Clock className={cls} strokeWidth={1.75} aria-hidden="true" />;
  }
}

export function ProfileHubNav({
  sections,
  activeSection,
  onSelectSection,
}: ProfileHubNavProps) {
  const countsById = new Map(sections.map((s) => [s.id, s.count]));
  const allSectionEntries = HUB_SECTIONS.map((def) => ({
    ...def,
    count: countsById.get(def.id) ?? 0,
  }));

  const primaryTabs = allSectionEntries.filter((s) => PRIMARY_TAB_IDS.has(s.id));
  const secondaryCategories = allSectionEntries.filter((s) => !PRIMARY_TAB_IDS.has(s.id));
  const activeSecondary = secondaryCategories.find((s) => s.id === activeSection);
  const activeDef = allSectionEntries.find((s) => s.id === activeSection) ?? primaryTabs[0];

  return (
    <div className="border-b border-[var(--border-subtle)]">
      {/* Compact Mobile Section Selector */}
      <div className="flex md:hidden items-center justify-between gap-2 pb-3">
        <DropdownMenu
          align="left"
          label="Switch profile section"
          className="w-full"
          menuClassName="w-full min-w-[240px]"
          trigger={
            <button
              type="button"
              className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-main)] flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-2 min-w-0">
                <SectionIcon id={activeSection} />
                <span className="truncate">{activeDef?.label || 'Overview'}</span>
              </span>
              <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
            </button>
          }
        >
          {allSectionEntries.map((sec) => (
            <DropdownMenuItem
              key={sec.id}
              selected={sec.id === activeSection}
              icon={<SectionIcon id={sec.id} />}
              onClick={() => onSelectSection(sec.id)}
            >
              <span className="flex items-center justify-between gap-2 w-full">
                <span>{sec.label}</span>
                <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                  {sec.count}
                </span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenu>
      </div>

      {/* Desktop / Tablet Single-Row Underline Tabs + Secondary Categories Overflow */}
      <div className="hidden md:flex items-center justify-between gap-3">
        <nav
          aria-label="Knowledge profile sections"
          className="flex flex-wrap items-center gap-x-5 gap-y-1 flex-1 min-w-0"
        >
          {primaryTabs.map((section) => {
            const isActive = activeSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectSection(section.id)}
                className={`relative py-2.5 text-[13px] whitespace-nowrap border-b-2 transition-colors duration-[140ms] cursor-pointer inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'border-[var(--brand-accent)] text-[var(--text-main)] font-semibold'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium'
                }`}
              >
                <SectionIcon id={section.id} />
                <span>{section.shortLabel}</span>
                {section.count > 0 && (
                  <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                    {section.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <DropdownMenu
          align="right"
          label="More profile categories"
          trigger={
            <Button
              variant={activeSecondary ? 'secondary' : 'ghost'}
              size="sm"
              className={`shrink-0 mb-1 ${
                activeSecondary
                  ? 'border-[var(--brand-border)] text-[var(--brand-text)]'
                  : ''
              }`}
            >
              {activeSecondary ? (
                <>
                  <SectionIcon id={activeSecondary.id} />
                  <span>{activeSecondary.shortLabel}</span>
                  <span className="text-[11px] font-mono tabular-nums">
                    {activeSecondary.count}
                  </span>
                </>
              ) : (
                <span>More categories</span>
              )}
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          }
        >
          {secondaryCategories.map((def) => (
            <DropdownMenuItem
              key={def.id}
              selected={def.id === activeSection}
              icon={<SectionIcon id={def.id} />}
              onClick={() => onSelectSection(def.id)}
            >
              <span className="flex items-center justify-between gap-2 w-full">
                <span>{def.label}</span>
                <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                  {def.count}
                </span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenu>
      </div>
    </div>
  );
}
