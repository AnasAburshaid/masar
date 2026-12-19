'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { FullJourney } from '@/types/journey';
import {
  getChecklistCompletionPercentage,
  getTopicCompletionPercentage,
  ProjectHighlight,
} from '@/lib/journeyOverviewHelpers';

interface JourneyOverviewHeroProps {
  journey: FullJourney;
  projectHighlights: ProjectHighlight[];
  onJumpToPhase: (sectionId: number) => void;
}

export function JourneyOverviewHero({
  journey,
  projectHighlights,
  onJumpToPhase,
}: JourneyOverviewHeroProps) {
  const [showBrief, setShowBrief] = useState(true);

  const progress = journey.progress;
  const pct = getTopicCompletionPercentage(progress);
  const checklistPct = getChecklistCompletionPercentage(progress);
  const hasRichBrief =
    (journey.goals?.length ?? 0) > 0 ||
    (journey.expected_outcomes?.length ?? 0) > 0 ||
    (journey.target_skills?.length ?? 0) > 0;
  const totalSubitems = progress.total_subitems ?? 0;
  const completedSubitems = progress.completed_subitems ?? 0;
  const totalModules = progress.total_modules ?? 0;
  const completedModules = progress.completed_modules ?? 0;
  const totalProjects = progress.total_projects ?? 0;
  const completedProjects = progress.completed_projects ?? 0;

  return (
    <section
      aria-label="Learning journey overview"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
    >
      {/* Top Progress & Schedule Summary */}
      <div className="p-6 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 min-w-0 flex-1 max-w-2xl">
            {(journey.estimated_duration || journey.weekly_study_schedule) && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--text-muted)]">
                {journey.estimated_duration && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-main)]">
                    <svg
                      className="w-3.5 h-3.5 text-[var(--brand-text)] shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.9}
                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    <span>{journey.estimated_duration}</span>
                  </span>
                )}
                {journey.weekly_study_schedule && (
                  <span className="inline-flex items-center gap-1.5">
                    <svg
                      className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.9}
                        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                    <span>{journey.weekly_study_schedule}</span>
                  </span>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="w-full h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--brand-accent)] transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                <span>
                  <strong className="font-semibold text-[var(--text-main)]">
                    {progress.completed_topics}
                  </strong>{' '}
                  of {progress.total_topics} topics completed
                </span>
                <span className="font-semibold text-[var(--brand-text)]">
                  {pct}% topic completion
                </span>
              </div>
              {totalSubitems > 0 && checklistPct !== null && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                  <span>
                    Checklist completion: {completedSubitems} of {totalSubitems} items
                  </span>
                  <span>{checklistPct}%</span>
                </div>
              )}
            </div>
          </div>

          {/* 3 Quiet Overview Numbers */}
          <div className="grid grid-cols-3 gap-6 lg:pl-8 lg:border-l border-[var(--border-subtle)] shrink-0">
            <div>
              <span className="text-xs text-[var(--text-muted)] block">Phases</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums text-[var(--text-main)]">
                {journey.sections.filter((s) => s.progress.is_complete && s.progress.total_topics > 0).length}
                <span className="text-sm font-normal text-[var(--text-muted)]">
                  /{journey.sections.length}
                </span>
              </span>
            </div>

            <div>
              <span className="text-xs text-[var(--text-muted)] block">Modules</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums text-[var(--text-main)]">
                {completedModules}
                <span className="text-sm font-normal text-[var(--text-muted)]">
                  /{totalModules}
                </span>
              </span>
            </div>

            <div>
              <span className="text-xs text-[var(--text-muted)] block">Projects</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums text-[var(--brand-text)]">
                {completedProjects}
                <span className="text-sm font-normal text-[var(--text-muted)]">
                  /{totalProjects}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Toggle for Roadmap Goals, Outcomes & Target Skills */}
        {hasRichBrief && (
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                Roadmap outcomes &amp; focus skills
              </h2>
              <button
                type="button"
                onClick={() => setShowBrief((prev) => !prev)}
                className="text-xs font-medium text-[var(--brand-text)] hover:underline cursor-pointer"
              >
                {showBrief ? 'Hide details' : 'Show details'}
              </button>
            </div>

            {showBrief && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                {(journey.goals?.length ?? 0) > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-semibold text-[var(--text-main)]">Learning goals</h3>
                    <ul className="space-y-1.5 text-[var(--text-muted)]">
                      {journey.goals!.map((goal, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--brand-highlight)] shrink-0" />
                          <span>{goal}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(journey.expected_outcomes?.length ?? 0) > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-semibold text-[var(--text-main)]">Expected outcomes</h3>
                    <ul className="space-y-1.5 text-[var(--text-muted)]">
                      {journey.expected_outcomes!.map((outcome, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                          <span>{outcome}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(journey.target_skills?.length ?? 0) > 0 && (
                  <div className="md:col-span-2 flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] font-medium text-[var(--text-muted)] mr-1">
                      Target technologies:
                    </span>
                    {journey.target_skills!.map((skill) => (
                      <span
                        key={skill}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-main)]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Practical Projects & Milestones Highlight Strip */}
      {projectHighlights.length > 0 && (
        <div className="px-6 py-4 bg-[var(--bg-page)] border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-xs font-semibold text-[var(--text-main)] block">
              Practical projects in this roadmap ({projectHighlights.length})
            </span>
            <p className="text-xs text-[var(--text-muted)] truncate">
              {projectHighlights.map((p) => p.title).join(', ')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {projectHighlights.slice(0, 3).map((proj) => (
              <Link
                key={proj.topicId}
                href={`/journeys/${journey.id}/phases/${proj.sectionId}?itemId=${proj.topicId}`}
                onClick={() => onJumpToPhase(proj.sectionId)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  proj.isComplete
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--brand-border)] text-[var(--text-main)]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    proj.isComplete ? 'bg-emerald-500' : 'bg-[var(--brand-highlight)]'
                  }`}
                />
                <span className="max-w-[180px] truncate">{proj.title}</span>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {proj.percentage}%
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
