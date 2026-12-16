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
  const topSkills = getTopSkillsHighlight(confirmedItems, 10);
  const totalSkillsCount = getItemsForHubSection(confirmedItems, 'skills').length;
  const experienceItems = getItemsForHubSection(confirmedItems, 'experience');
  const projectItems = getItemsForHubSection(confirmedItems, 'projects');
  const educationItems = getItemsForHubSection(confirmedItems, 'education');
  const goalItems = getItemsForHubSection(confirmedItems, 'goals');
  const languageItems = getItemsForHubSection(confirmedItems, 'languages');
  const knowledgeItems = getItemsForHubSection(confirmedItems, 'knowledge');
  const recentActivity = getRecentProfileActivity(confirmedItems, 4);

  const readinessScore = intelligence ? intelligence.completeness.score : completeness.score;
  const currentCount = intelligence?.timeline.current_count ?? confirmedItems.length;
  const pendingCount = intelligence?.timeline.pending_count ?? 0;
  const suggestionCount = intelligence?.suggestions.length ?? 0;

  const firstActionableSection =
    intelligence?.completeness.sections.find((s) => s.status !== 'complete' && s.action_label) ??
    null;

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
      {/* Band 1: Calm Hero Summary & 3 Scannable Metrics */}
      <section className="rounded-2xl border border-teal-200/80 dark:border-teal-500/25 bg-gradient-to-br from-teal-50/75 via-[var(--bg-surface)] to-sky-50/65 dark:from-teal-950/30 dark:via-[var(--bg-surface)] dark:to-sky-950/20 p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-teal-600/15 dark:bg-teal-500/20 text-teal-800 dark:text-teal-200 font-semibold text-base flex items-center justify-center shrink-0">
                  {userEmail?.charAt(0).toUpperCase() || 'M'}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold tracking-tight text-[var(--text-main)] truncate">
                    {userEmail || 'Developer Profile'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {confirmedItems.length} confirmed {confirmedItems.length === 1 ? 'record' : 'records'}
                    {intelligence?.timeline
                      ? ` · ${intelligence.timeline.current_count} active · ${intelligence.timeline.historical_count} historical`
                      : ''}
                  </p>
                </div>
              </div>

              {!isEditingBio && (
                <button
                  type="button"
                  onClick={onStartEditBio}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-surface)]/90 border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer shrink-0"
                >
                  {bio ? 'Edit bio' : 'Add bio'}
                </button>
              )}
            </div>

            {isEditingBio ? (
              <form onSubmit={onSaveBio} className="space-y-3">
                <textarea
                  value={bioInput}
                  onChange={(e) => onChangeBioInput(e.target.value)}
                  placeholder="Summarize your engineering role, strengths, and career focus..."
                  rows={3}
                  maxLength={1000}
                  className="w-full text-sm p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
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
                    {isSavingBio ? 'Saving...' : 'Save bio'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-sm text-[var(--text-muted)] leading-relaxed max-w-[70ch]">
                {bio ||
                  'Add a concise summary of your technical background so AI Mentor and generated roadmaps match your experience.'}
              </p>
            )}
          </div>

          {/* 3 Quiet Overview Numbers */}
          <div className="grid grid-cols-3 gap-5 lg:pl-7 lg:border-l border-[var(--border-subtle)] shrink-0">
            <div>
              <span className="text-xs text-[var(--text-muted)] block">Readiness</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                {readinessScore}%
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigateSection('skills')}
              className="text-left group cursor-pointer"
            >
              <span className="text-xs text-[var(--text-muted)] group-hover:text-[var(--text-main)] block">
                Active
              </span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums text-[var(--text-main)]">
                {currentCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (pendingCount > 0) {
                  onReviewPending();
                } else {
                  onNavigateSection('activity');
                }
              }}
              className="text-left group cursor-pointer"
            >
              <span className="text-xs text-[var(--text-muted)] group-hover:text-[var(--text-main)] block">
                {pendingCount > 0 ? 'Pending' : 'Alerts'}
              </span>
              <span
                className={`mt-1 block text-2xl font-semibold tabular-nums ${
                  pendingCount > 0 || suggestionCount > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[var(--text-main)]'
                }`}
              >
                {pendingCount > 0 ? pendingCount : suggestionCount}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Band 2: Clean 6-Section Readiness Grid + Indigo Career Focus */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Profile Readiness
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Section-by-section coverage used by AI Mentor and recommendations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('activity')}
              className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline shrink-0 cursor-pointer"
            >
              Quality audit
            </button>
          </div>

          {intelligence ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {intelligence.completeness.sections.map((sec) => {
                  const dotClass =
                    sec.status === 'complete'
                      ? 'bg-emerald-500'
                      : sec.status === 'partial'
                        ? 'bg-amber-500'
                        : 'bg-slate-300 dark:bg-slate-600';
                  const tileTone =
                    sec.status === 'complete'
                      ? 'bg-emerald-500/5 border-emerald-500/20 text-[var(--text-main)]'
                      : sec.status === 'partial'
                        ? 'bg-amber-500/6 border-amber-500/25 text-[var(--text-main)] hover:border-amber-500/50'
                        : 'bg-[var(--bg-page)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)]';

                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => {
                        if (sec.id === 'summary') {
                          onStartEditBio();
                        } else if (sec.action_section) {
                          onNavigateSection(sec.action_section as ProfileHubSectionId);
                        }
                      }}
                      title={sec.summary}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${tileTone}`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                        <span className="text-xs font-semibold truncate">{sec.label}</span>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] truncate pl-4">
                        {sec.status === 'complete'
                          ? 'Complete'
                          : sec.status === 'partial'
                            ? 'Needs detail'
                            : 'Missing'}
                      </p>
                    </button>
                  );
                })}
              </div>

              {(firstActionableSection || suggestionCount > 0) && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-muted)]">
                    {firstActionableSection
                      ? `Next step: ${firstActionableSection.detail}`
                      : `${suggestionCount} quality ${suggestionCount === 1 ? 'check' : 'checks'} ready for review.`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!firstActionableSection) {
                        onNavigateSection('activity');
                      } else if (firstActionableSection.id === 'summary') {
                        onStartEditBio();
                      } else if (firstActionableSection.action_section) {
                        onNavigateSection(
                          firstActionableSection.action_section as ProfileHubSectionId
                        );
                      }
                    }}
                    className="font-semibold text-teal-700 dark:text-teal-300 hover:underline shrink-0 cursor-pointer"
                  >
                    {firstActionableSection?.action_label || 'Review alerts'}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2.5">
              {completeness.attentionItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2 border-b last:border-b-0 border-[var(--border-subtle)] text-xs"
                >
                  <span className="text-[var(--text-muted)]">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => handleAttentionAction(item.actionType)}
                    className="shrink-0 font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    {item.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Career Focus (Clean Sky Accent matching Dashboard palette) */}
        <section className="lg:col-span-5 rounded-2xl border border-sky-200/75 dark:border-sky-500/25 bg-sky-50/55 dark:bg-sky-950/15 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Career Goals
              </h3>
              <div className="flex items-center gap-3">
                {goalItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigateSection('goals')}
                    className="text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    View all ({goalItems.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenAddModal('goal')}
                  className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>

            {goalItems.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] leading-relaxed pt-1">
                Set target engineering roles or certifications so AI Mentor aligns your learning milestones.
              </p>
            ) : (
              <ul className="divide-y divide-sky-200/60 dark:divide-sky-500/20">
                {goalItems.slice(0, 3).map((goal) => (
                  <li key={goal.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => onInspectItem(goal)}
                        className="text-xs font-semibold text-[var(--text-main)] hover:text-sky-700 dark:hover:text-sky-300 text-left cursor-pointer"
                      >
                        {goal.name}
                      </button>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {[formatStatusLabel(goal.status), formatDateRangeLabel(goal)]
                          .filter(Boolean)
                          .join(' · ') || 'Active target'}
                      </p>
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

      {/* Band 3: Core Stack + Experience, Projects & Education Highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Core Stack
            </h3>
            <div className="flex items-center gap-3">
              {totalSkillsCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('skills')}
                  className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  All ({totalSkillsCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenAddModal('skill')}
                className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                + Add
              </button>
            </div>
          </div>

          {topSkills.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Add skills or extract them from a resume in Document Library.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {topSkills.map((skill) => {
                const isStrong = skill.level === 'expert' || skill.level === 'advanced';
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => onInspectItem(skill)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                      isStrong
                        ? 'bg-teal-500/8 border-teal-500/25 text-[var(--text-main)] hover:border-teal-500/60'
                        : 'bg-[var(--bg-page)] border-[var(--border-subtle)] text-[var(--text-main)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="font-medium">{skill.name}</span>
                    {skill.level && (
                      <span className="text-[10px] capitalize text-teal-700 dark:text-teal-300">
                        {skill.level}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {(languageItems.length > 0 || knowledgeItems.length > 0) && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-xs">
              {languageItems.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)] truncate">
                    Languages: {languageItems.slice(0, 4).map((l) => l.name).join(', ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('languages')}
                    className="text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline shrink-0 cursor-pointer"
                  >
                    {languageItems.length}
                  </button>
                </div>
              )}
              {knowledgeItems.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)] truncate">
                    Domains: {knowledgeItems.slice(0, 3).map((k) => k.name).join(', ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('knowledge')}
                    className="text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline shrink-0 cursor-pointer"
                  >
                    {knowledgeItems.length}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Experience, Projects &amp; Education
            </h3>
            <div className="flex items-center gap-3 text-xs">
              {experienceItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('experience')}
                  className="font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Experience ({experienceItems.length})
                </button>
              )}
              {projectItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('projects')}
                  className="font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Projects ({projectItems.length})
                </button>
              )}
              {educationItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('education')}
                  className="font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Education ({educationItems.length})
                </button>
              )}
            </div>
          </div>

          {experienceItems.length === 0 && projectItems.length === 0 && educationItems.length === 0 ? (
            <div className="py-2 space-y-2.5">
              <p className="text-xs text-[var(--text-muted)]">
                Add roles, engineering projects, or degrees to give AI Mentor real context about what you have built.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAddModal('experience')}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  Add experience
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAddModal('project')}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  Add project
                </button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {[...experienceItems.slice(0, 2), ...projectItems.slice(0, 2), ...educationItems.slice(0, 1)]
                .slice(0, 4)
                .map((entry) => (
                  <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectItem(entry)}
                          className="text-xs font-semibold text-[var(--text-main)] hover:text-teal-700 dark:hover:text-teal-300 text-left cursor-pointer"
                        >
                          {entry.name}
                        </button>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                          {formatCategoryLabel(entry.category)}
                        </span>
                        {entry.is_current && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                            Current
                          </span>
                        )}
                      </div>
                      {(entry.organization || entry.role || formatDateRangeLabel(entry)) && (
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          {[entry.organization, entry.role, formatDateRangeLabel(entry)]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenEditModal(entry)}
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

      {/* Band 4: Compact Recent Activity Strip */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-5 py-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[var(--text-main)]">
            Recent Activity
          </h3>
          <button
            type="button"
            onClick={() => onNavigateSection('activity')}
            className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
          >
            View full timeline
          </button>
        </div>

        {intelligence && intelligence.activities.length > 0 ? (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {intelligence.activities.slice(0, 3).map((act, idx) => (
              <li
                key={act.id ? `ov-act-${act.id}` : `ov-synth-${act.event_type}-${idx}`}
                className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-[var(--text-main)] truncate">{act.description}</span>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                  {formatRelativeDateLabel(act.created_at)}
                </span>
              </li>
            ))}
          </ul>
        ) : recentActivity.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Uploads, extractions, and profile changes will appear here chronologically.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {recentActivity.slice(0, 3).map((item) => (
              <li key={item.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigateSection(SECTION_BY_CATEGORY[item.category])}
                  className="text-[var(--text-main)] hover:text-teal-700 dark:hover:text-teal-300 truncate text-left cursor-pointer"
                >
                  {item.name} ({formatCategoryLabel(item.category)})
                </button>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                  {formatRelativeDateLabel(item.updated_at || item.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
