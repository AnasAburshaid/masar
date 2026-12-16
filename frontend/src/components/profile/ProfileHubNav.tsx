'use client';

import React from 'react';
import type { ProfileHubSectionId, VisibleHubSection } from '@/lib/profileHubHelpers';

interface ProfileHubNavProps {
  sections: VisibleHubSection[];
  activeSection: ProfileHubSectionId;
  onSelectSection: (sectionId: ProfileHubSectionId) => void;
  completenessScore: number;
  inferredCount: number;
  onReviewPending?: () => void;
}

const WORKSPACE_SECTIONS = new Set<ProfileHubSectionId>([
  'overview',
  'documents',
  'activity',
]);

function SectionIcon({ id }: { id: ProfileHubSectionId }) {
  const cls = 'w-4 h-4 shrink-0';
  switch (id) {
    case 'overview':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M4 6a2 2 0 012-2h4a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm10 0a2 2 0 012-2h2a2 2 0 012 2v12a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h4a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2z"
          />
        </svg>
      );
    case 'skills':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
          />
        </svg>
      );
    case 'experience':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
          />
        </svg>
      );
    case 'projects':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
          />
        </svg>
      );
    case 'education':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z"
          />
        </svg>
      );
    case 'languages':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129"
          />
        </svg>
      );
    case 'goals':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M13 10V3L4 14h7v7l9-11h-7z"
          />
        </svg>
      );
    case 'knowledge':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
          />
        </svg>
      );
    case 'documents':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
      );
    case 'activity':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      );
  }
}

export function ProfileHubNav({
  sections,
  activeSection,
  onSelectSection,
  completenessScore,
  inferredCount,
  onReviewPending,
}: ProfileHubNavProps) {
  const workspaceItems = sections.filter((s) => WORKSPACE_SECTIONS.has(s.id));
  const recordItems = sections.filter((s) => !WORKSPACE_SECTIONS.has(s.id));

  const renderDesktopButton = (section: VisibleHubSection) => {
    const isActive = activeSection === section.id;
    return (
      <button
        key={section.id}
        type="button"
        onClick={() => onSelectSection(section.id)}
        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
          isActive
            ? 'bg-teal-600/12 text-teal-800 dark:bg-teal-500/18 dark:text-teal-200 font-semibold'
            : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <SectionIcon id={section.id} />
          <span className="truncate">{section.label}</span>
        </span>
        {section.count > 0 && (
          <span
            className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
              isActive
                ? 'bg-teal-600/15 text-teal-800 dark:bg-teal-400/20 dark:text-teal-100'
                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
            }`}
          >
            {section.count}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside aria-label="Profile sections" className="w-full lg:w-60 shrink-0">
      {/* Mobile / Tablet wrapped navigation (zero horizontal scroll) */}
      <div className="lg:hidden flex flex-wrap gap-2">
        {sections.map((section) => {
          const isActive = activeSection === section.id;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => onSelectSection(section.id)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                isActive
                  ? 'bg-teal-600 text-white border-teal-600 dark:bg-teal-500 dark:border-teal-500 dark:text-slate-950'
                  : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              <SectionIcon id={section.id} />
              <span>{section.shortLabel}</span>
              {section.count > 0 && (
                <span
                  className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-md ${
                    isActive
                      ? 'bg-white/20 text-white dark:bg-slate-950/15 dark:text-slate-950'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {section.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Desktop vertical navigation rail */}
      <div className="hidden lg:block sticky top-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 space-y-4">
        <nav className="space-y-4">
          <div className="space-y-1">
            {workspaceItems.map(renderDesktopButton)}
          </div>

          {recordItems.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1">
              <p className="px-3 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                Profile Records
              </p>
              {recordItems.map(renderDesktopButton)}
            </div>
          )}
        </nav>

        <div className="pt-3 border-t border-[var(--border-subtle)] px-2 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-muted)] font-medium">Readiness</span>
            <span className="font-semibold tabular-nums text-teal-700 dark:text-teal-300">
              {completenessScore}%
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
              style={{ width: `${completenessScore}%` }}
            />
          </div>

          {inferredCount > 0 && onReviewPending && (
            <button
              type="button"
              onClick={onReviewPending}
              className="w-full mt-1 px-2.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-xs font-medium text-left hover:bg-amber-500/15 transition-colors cursor-pointer"
            >
              {inferredCount} pending review
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
