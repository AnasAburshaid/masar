'use client';

import React from 'react';
import type {
  ProfileCategory,
  ProfileIntelligenceResponse,
  ProfileItem,
} from '@/types/profile';
import {
  formatCategoryLabel,
  formatDateRangeLabel,
  formatRelativeDateLabel,
  formatStatusLabel,
  getItemsForHubSection,
  getRecentProfileActivity,
  getTopSkillsHighlight,
  SECTION_BY_CATEGORY,
  type ProfileAttentionItem,
  type ProfileCompletenessSummary,
  type ProfileHubSectionId,
} from '@/lib/profileHubHelpers';

interface ProfileOverviewPanelProps {
  userEmail?: string;
  bio: string;
  bioInput: string;
  isEditingBio: boolean;
  isSavingBio: boolean;
  onStartEditBio: () => void;
  onCancelEditBio: () => void;
  onChangeBioInput: (val: string) => void;
  onSaveBio: (e: React.FormEvent) => void;
  confirmedItems: ProfileItem[];
  completeness: ProfileCompletenessSummary;
  intelligence?: ProfileIntelligenceResponse | null;
  onNavigateSection: (sectionId: ProfileHubSectionId) => void;
  onOpenAddModal: (category: ProfileCategory) => void;
  onOpenEditModal: (item: ProfileItem) => void;
  onInspectItem: (item: ProfileItem) => void;
  onReviewPending: () => void;
}

export function ProfileOverviewPanel({
  userEmail,
  bio,
  bioInput,
  isEditingBio,
  isSavingBio,
  onStartEditBio,
  onCancelEditBio,
  onChangeBioInput,
  onSaveBio,
  confirmedItems,
  completeness,
  intelligence = null,
  onNavigateSection,
  onOpenAddModal,
  onOpenEditModal,
  onInspectItem,
  onReviewPending,
}: ProfileOverviewPanelProps) {
  const topSkills = getTopSkillsHighlight(confirmedItems, 12);
  const totalSkillsCount = getItemsForHubSection(confirmedItems, 'skills').length;
  const experienceItems = getItemsForHubSection(confirmedItems, 'experience');
  const projectItems = getItemsForHubSection(confirmedItems, 'projects');
  const educationItems = getItemsForHubSection(confirmedItems, 'education');
  const goalItems = getItemsForHubSection(confirmedItems, 'goals');
  const languageItems = getItemsForHubSection(confirmedItems, 'languages');
  const knowledgeItems = getItemsForHubSection(confirmedItems, 'knowledge');
  const recentActivity = getRecentProfileActivity(confirmedItems, 5);

  const handleAttentionAction = (action: ProfileAttentionItem['actionType']) => {
    switch (action) {
      case 'review':
        onReviewPending();
        break;
      case 'bio':
        onStartEditBio();
        break;
      case 'add_goal':
        onOpenAddModal('goal');
        break;
      case 'add_project':
        onOpenAddModal('project');
        break;
      case 'add_skill':
        onOpenAddModal('skill');
        break;
    }
  };

  return (
    <div className="space-y-6">
      {/* Professional Identity & Summary */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-teal-600/12 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold text-base flex items-center justify-center shrink-0">
              {userEmail?.charAt(0).toUpperCase() || 'M'}
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold tracking-tight text-[var(--text-main)]">
                {userEmail || 'Developer Profile'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {confirmedItems.length} confirmed {confirmedItems.length === 1 ? 'entry' : 'entries'} across your background
              </p>
            </div>
          </div>

          {!isEditingBio && (
            <button
              type="button"
              onClick={onStartEditBio}
              className="self-start px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              {bio ? 'Edit summary' : 'Add summary'}
            </button>
          )}
        </div>

        <div className="pt-4 border-t border-[var(--border-subtle)]">
          <h3 className="text-xs font-semibold text-[var(--text-main)] mb-2">
            Professional Summary
          </h3>

          {isEditingBio ? (
            <form onSubmit={onSaveBio} className="space-y-3">
              <textarea
                value={bioInput}
                onChange={(e) => onChangeBioInput(e.target.value)}
                placeholder="Summarize your technical focus, strengths, and career background..."
                rows={3}
                maxLength={1000}
                className="w-full text-sm p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onCancelEditBio}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingBio}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 cursor-pointer"
                >
                  {isSavingBio ? 'Saving...' : 'Save summary'}
                </button>
              </div>
            </form>
          ) : (
            <p className="text-sm text-[var(--text-muted)] leading-relaxed max-w-[75ch]">
              {bio ||
                'Add a concise summary of your engineering background and focus so Masar personalizes roadmaps and recommendations to your level.'}
            </p>
          )}
        </div>
      </section>

      {/* Attention Needed / Profile Readiness + Career Direction */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Profile Completeness
              </h3>
              {intelligence?.timeline && (
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  {intelligence.timeline.current_count} current /{' '}
                  {intelligence.timeline.historical_count} historical confirmed entries
                </p>
              )}
            </div>
            <span className="text-xs font-semibold tabular-nums text-teal-700 dark:text-teal-300 shrink-0">
              {intelligence
                ? `${intelligence.completeness.strong_sections}/${intelligence.completeness.total_sections} sections strong (${intelligence.completeness.score}%)`
                : `${completeness.completedChecks}/${completeness.totalChecks} core areas (${completeness.score}%)`}
            </span>
          </div>

          <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-600 dark:bg-teal-400 transition-all duration-300"
              style={{
                width: `${intelligence ? intelligence.completeness.score : completeness.score}%`,
              }}
            />
          </div>

          {intelligence ? (
            <div className="space-y-3">
              <ul className="space-y-2">
                {intelligence.completeness.sections.map((sec) => {
                  const statusTone =
                    sec.status === 'complete'
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : sec.status === 'partial'
                        ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]';
                  const statusText =
                    sec.status === 'complete'
                      ? 'Strong'
                      : sec.status === 'partial'
                        ? 'Needs detail'
                        : 'Missing';

                  return (
                    <li
                      key={sec.id}
                      className="flex items-center justify-between gap-3 py-1.5 border-b last:border-b-0 border-[var(--border-subtle)]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-[var(--text-main)]">
                            {sec.label}
                          </span>
                          <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${statusTone}`}>
                            {statusText}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          {sec.summary}
                        </p>
                      </div>

                      {sec.action_label && (
                        <button
                          type="button"
                          onClick={() => {
                            if (sec.id === 'summary') {
                              onStartEditBio();
                            } else if (sec.action_section) {
                              onNavigateSection(sec.action_section as ProfileHubSectionId);
                            }
                          }}
                          className="shrink-0 text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                        >
                          {sec.action_label}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>

              {intelligence.suggestions.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-muted)]">
                    {intelligence.suggestions.length} reviewable{' '}
                    {intelligence.suggestions.length === 1 ? 'suggestion' : 'suggestions'} detected
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('activity')}
                    className="font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    Inspect quality checks
                  </button>
                </div>
              )}
            </div>
          ) : completeness.attentionItems.length > 0 ? (
            <ul className="space-y-2.5 pt-1">
              {completeness.attentionItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2 border-b last:border-b-0 border-[var(--border-subtle)]"
                >
                  <span className="text-xs text-[var(--text-muted)] leading-snug">
                    {item.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAttentionAction(item.actionType)}
                    className="shrink-0 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    {item.actionLabel}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              All core profile sections are populated and up to date.
            </p>
          )}
        </section>

        {/* Career Direction & Goals */}
        <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Career Direction &amp; Goals
              </h3>
              {goalItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('goals')}
                  className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Explore all ({goalItems.length})
                </button>
              )}
            </div>

            {goalItems.length === 0 ? (
              <div className="py-4 space-y-2.5">
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  No career goals set yet. Adding target roles or milestones helps AI Mentor prioritize relevant phases.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAddModal('goal')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  Add a goal
                </button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {goalItems.slice(0, 3).map((goal) => (
                  <li
                    key={goal.id}
                    className="p-3 rounded-xl bg-[var(--bg-subtle)]/60 border border-[var(--border-subtle)] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectItem(goal)}
                          className="text-xs font-semibold text-[var(--text-main)] hover:text-teal-700 dark:hover:text-teal-300 text-left cursor-pointer"
                        >
                          {goal.name}
                        </button>
                        {goal.status && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300">
                            {formatStatusLabel(goal.status)}
                          </span>
                        )}
                      </div>
                      {(formatDateRangeLabel(goal) || goal.description) && (
                        <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                          {formatDateRangeLabel(goal)
                            ? `${formatDateRangeLabel(goal)}${goal.description ? ' — ' : ''}`
                            : ''}
                          {goal.description || ''}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenEditModal(goal)}
                      className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Key Skills & Technologies Summary */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Key Skills &amp; Technologies
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Highest-proficiency and foundational capabilities
              {totalSkillsCount > topSkills.length
                ? ` — showing ${topSkills.length} of ${totalSkillsCount}`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {totalSkillsCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigateSection('skills')}
                className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                Explore all ({totalSkillsCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAddModal('skill')}
              className="text-xs font-medium px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-main)] hover:bg-[var(--border-subtle)] cursor-pointer"
            >
              Add skill
            </button>
          </div>
        </div>

        {topSkills.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No skills or technologies added yet. Add your stack or extract them from a resume.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {topSkills.map((skill) => (
              <button
                key={skill.id}
                type="button"
                onClick={() => onOpenEditModal(skill)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-teal-500/50 transition-colors cursor-pointer"
              >
                <span className="font-medium text-[var(--text-main)]">{skill.name}</span>
                {skill.level && (
                  <span className="text-[11px] capitalize text-teal-700 dark:text-teal-300">
                    {skill.level}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Experience & Projects Highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Experience
            </h3>
            {experienceItems.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateSection('experience')}
                className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                View all ({experienceItems.length})
              </button>
            )}
          </div>

          {experienceItems.length === 0 ? (
            <div className="py-3 space-y-2">
              <p className="text-xs text-[var(--text-muted)]">
                No work or internship experience recorded yet.
              </p>
              <button
                type="button"
                onClick={() => onOpenAddModal('experience')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                Add experience
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {experienceItems.slice(0, 3).map((exp) => (
                <div key={exp.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectItem(exp)}
                      className="text-sm font-medium text-[var(--text-main)] hover:text-teal-700 dark:hover:text-teal-300 text-left cursor-pointer"
                    >
                      {exp.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEditModal(exp)}
                      className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                  {(exp.organization || formatDateRangeLabel(exp)) && (
                    <p className="text-xs text-[var(--text-muted)]">
                      {[exp.organization, formatDateRangeLabel(exp)].filter(Boolean).join(' / ')}
                    </p>
                  )}
                  {exp.description && (
                    <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                      {exp.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Projects
            </h3>
            {projectItems.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateSection('projects')}
                className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                View all ({projectItems.length})
              </button>
            )}
          </div>

          {projectItems.length === 0 ? (
            <div className="py-3 space-y-2">
              <p className="text-xs text-[var(--text-muted)]">
                No practical projects highlighted yet.
              </p>
              <button
                type="button"
                onClick={() => onOpenAddModal('project')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                Add project
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {projectItems.slice(0, 3).map((proj) => (
                <div key={proj.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-[var(--text-main)]">{proj.name}</p>
                    <button
                      type="button"
                      onClick={() => onOpenEditModal(proj)}
                      className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                  {proj.description && (
                    <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                      {proj.description}
                    </p>
                  )}
                  {proj.tools_used && proj.tools_used.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {proj.tools_used.slice(0, 4).map((tool) => (
                        <span
                          key={tool}
                          className="px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Education & Certifications Highlight (rendered only when data exists) */}
      {educationItems.length > 0 && (
        <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Education &amp; Certifications
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('education')}
              className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
            >
              View all ({educationItems.length})
            </button>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {educationItems.slice(0, 3).map((edu) => (
              <div key={edu.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => onInspectItem(edu)}
                    className="text-sm font-medium text-[var(--text-main)] hover:text-teal-700 dark:hover:text-teal-300 text-left cursor-pointer"
                  >
                    {edu.name}
                  </button>
                  <p className="text-xs text-[var(--text-muted)]">
                    {[edu.organization, edu.role, formatDateRangeLabel(edu)].filter(Boolean).join(' / ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenEditModal(edu)}
                  className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0 cursor-pointer"
                >
                  Edit
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Supporting Languages & Knowledge + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {(languageItems.length > 0 || knowledgeItems.length > 0) && (
          <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Languages &amp; Domain Knowledge
            </h3>

            {languageItems.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    Languages ({languageItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('languages')}
                    className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {languageItems.slice(0, 8).map((lang) => (
                    <span
                      key={lang.id}
                      className="px-2.5 py-1 rounded-lg text-xs bg-[var(--bg-subtle)] text-[var(--text-main)]"
                    >
                      {lang.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {knowledgeItems.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    Domain Knowledge ({knowledgeItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('knowledge')}
                    className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {knowledgeItems.slice(0, 6).map((item) => (
                    <span
                      key={item.id}
                      className="px-2.5 py-1 rounded-lg text-xs bg-[var(--bg-subtle)] text-[var(--text-main)]"
                    >
                      {item.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        <section
          className={`rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3.5 ${
            languageItems.length === 0 && knowledgeItems.length === 0 ? 'lg:col-span-2' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Recent Profile Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('activity')}
              className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
            >
              View full history
            </button>
          </div>

          {intelligence && intelligence.activities.length > 0 ? (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {intelligence.activities.slice(0, 5).map((act, idx) => (
                <li
                  key={act.id ? `ov-act-${act.id}` : `ov-synth-${act.event_type}-${idx}`}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--text-main)] truncate">
                      {act.description}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {formatRelativeDateLabel(act.created_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : recentActivity.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Recent additions, extractions, and edits to your profile will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recentActivity.map((item) => (
                <li
                  key={item.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onNavigateSection(SECTION_BY_CATEGORY[item.category])}
                      className="text-xs font-medium text-[var(--text-main)] hover:text-teal-700 dark:hover:text-teal-300 truncate block text-left cursor-pointer"
                    >
                      {item.name}
                    </button>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)] mt-0.5">
                      <span>{formatCategoryLabel(item.category)}</span>
                      <span aria-hidden="true">/</span>
                      <span>{formatRelativeDateLabel(item.updated_at || item.created_at)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenEditModal(item)}
                    className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0 cursor-pointer"
                  >
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
