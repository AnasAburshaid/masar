'use client';

import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Pencil,
  Plus,
} from 'lucide-react';
import type {
  ProfileCategory,
  ProfileIntelligenceResponse,
  ProfileItem,
} from '@/types/profile';
import {
  formatCategoryLabel,
  formatDateRangeLabel,
  formatProfileDisplayName,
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
import {
  Badge,
  Button,
  Card,
  ProgressBar,
} from '@/components/ui';

interface ProfileOverviewPanelProps {
  userEmail?: string;
  displayName?: string;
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
  displayName,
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
  const headingName = formatProfileDisplayName(userEmail, displayName);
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
      {/* Compact Profile Identity & Readiness Header */}
      <Card variant="default" padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-3.5 min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  aria-hidden="true"
                  className="w-11 h-11 rounded-[var(--radius-md)] bg-[var(--brand-soft)] border border-[var(--brand-border)] text-[var(--brand-text)] font-semibold text-[16px] flex items-center justify-center shrink-0"
                >
                  {headingName.charAt(0).toUpperCase() || 'M'}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-main)] truncate">
                      {headingName}
                    </h2>
                    <Badge variant="success" dot>
                      {confirmedItems.length} confirmed
                    </Badge>
                  </div>
                  <p className="text-[12px] text-[var(--text-muted)] truncate">
                    {userEmail ? `${userEmail} · ` : ''}
                    {intelligence?.timeline
                      ? `${intelligence.timeline.current_count} active · ${intelligence.timeline.historical_count} historical`
                      : `${confirmedItems.length} ${confirmedItems.length === 1 ? 'record' : 'records'} in profile`}
                  </p>
                </div>
              </div>

              {!isEditingBio && (
                <Button variant="secondary" size="sm" onClick={onStartEditBio} className="shrink-0">
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{bio ? 'Edit summary' : 'Add summary'}</span>
                </Button>
              )}
            </div>

            {isEditingBio ? (
              <form onSubmit={onSaveBio} className="space-y-2.5">
                <textarea
                  value={bioInput}
                  onChange={(e) => onChangeBioInput(e.target.value)}
                  placeholder="Summarize your engineering role, strengths, and career focus..."
                  rows={3}
                  maxLength={1000}
                  className="w-full text-[13px] p-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25 focus:border-[var(--brand-accent)]"
                />
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={onCancelEditBio}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={isSavingBio}>
                    {isSavingBio ? 'Saving...' : 'Save summary'}
                  </Button>
                </div>
              </form>
            ) : (
              <p className="text-[14px] text-[var(--text-muted)] leading-relaxed max-w-[70ch]">
                {bio ||
                  'Add a concise summary of your technical background so AI Mentor and generated roadmaps reflect your real experience.'}
              </p>
            )}
          </div>

          {/* Quiet Right Metrics Column */}
          <div className="grid grid-cols-3 gap-5 lg:pl-6 lg:border-l border-[var(--border-subtle)] shrink-0">
            <div>
              <span className="text-[12px] text-[var(--text-muted)] block">Readiness</span>
              <span className="mt-1 block text-[22px] font-semibold font-mono tabular-nums text-[var(--brand-text)]">
                {readinessScore}%
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigateSection('skills')}
              className="text-left group cursor-pointer"
            >
              <span className="text-[12px] text-[var(--text-muted)] group-hover:text-[var(--text-main)] block">
                Active
              </span>
              <span className="mt-1 block text-[22px] font-semibold font-mono tabular-nums text-[var(--text-main)]">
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
              <span className="text-[12px] text-[var(--text-muted)] group-hover:text-[var(--text-main)] block">
                {pendingCount > 0 ? 'Pending' : 'Alerts'}
              </span>
              <span
                className={`mt-1 block text-[22px] font-semibold font-mono tabular-nums ${
                  pendingCount > 0 || suggestionCount > 0
                    ? 'text-[var(--status-warning-text)]'
                    : 'text-[var(--text-main)]'
                }`}
              >
                {pendingCount > 0 ? pendingCount : suggestionCount}
              </span>
            </button>
          </div>
        </div>
      </Card>

      {/* Band 2: Compact Category Readiness Rows + Career Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card variant="default" padding="none" className="lg:col-span-7 overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[14px] font-semibold text-[var(--text-main)]">
                Profile Readiness
              </h3>
              <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                Confirmed coverage used for roadmap personalization
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigateSection('activity')}>
              Quality audit
            </Button>
          </div>

          <div className="px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/40">
            <ProgressBar
              value={readinessScore}
              tone={readinessScore >= 80 ? 'success' : 'brand'}
              size="sm"
              label="Overall profile readiness"
            />
          </div>

          {intelligence ? (
            <>
              <ul className="divide-y divide-[var(--border-subtle)]">
                {intelligence.completeness.sections.map((sec) => {
                  const statusBadge =
                    sec.status === 'complete'
                      ? { label: 'Complete', variant: 'success' as const }
                      : sec.status === 'partial'
                        ? { label: 'Needs detail', variant: 'warning' as const }
                        : { label: 'Missing', variant: 'neutral' as const };

                  return (
                    <li
                      key={sec.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/35 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-medium text-[var(--text-main)]">
                            {sec.label}
                          </span>
                          <Badge variant={statusBadge.variant} dot>
                            {statusBadge.label}
                          </Badge>
                        </div>
                        {sec.summary && (
                          <p className="text-[12px] text-[var(--text-muted)] truncate">
                            {sec.summary}
                          </p>
                        )}
                      </div>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (sec.id === 'summary') {
                            onStartEditBio();
                          } else if (sec.action_section) {
                            onNavigateSection(sec.action_section as ProfileHubSectionId);
                          }
                        }}
                        className="shrink-0"
                      >
                        {sec.status === 'complete'
                          ? 'View'
                          : sec.action_label || 'Complete'}
                      </Button>
                    </li>
                  );
                })}
              </ul>

              {(firstActionableSection || suggestionCount > 0) && (
                <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="text-[var(--text-muted)]">
                    {firstActionableSection
                      ? `Suggested next step: ${firstActionableSection.detail}`
                      : `${suggestionCount} quality ${suggestionCount === 1 ? 'check' : 'checks'} flagged in audit.`}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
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
                  >
                    <span>{firstActionableSection?.action_label || 'Review audit'}</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  </Button>
                </div>
              )}
            </>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {completeness.attentionItems.length === 0 ? (
                <li className="px-5 py-4 text-[13px] text-[var(--text-muted)] flex items-center gap-2">
                  <CheckCircle2
                    className="w-4 h-4 text-[var(--status-success-text)] shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Core profile sections look complete.</span>
                </li>
              ) : (
                completeness.attentionItems.map((item) => (
                  <li
                    key={item.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-[13px]"
                  >
                    <span className="text-[var(--text-muted)]">{item.label}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleAttentionAction(item.actionType)}
                      className="shrink-0"
                    >
                      {item.actionLabel}
                    </Button>
                  </li>
                ))
              )}
            </ul>
          )}
        </Card>

        {/* Career Goals Summary */}
        <Card variant="default" padding="none" className="lg:col-span-5 overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-[var(--text-main)]">
              Career Goals
            </h3>
            <div className="flex items-center gap-1.5">
              {goalItems.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => onNavigateSection('goals')}>
                  All ({goalItems.length})
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => onOpenAddModal('goal')}>
                <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Add</span>
              </Button>
            </div>
          </div>

          {goalItems.length === 0 ? (
            <div className="px-5 py-4 text-[13px] text-[var(--text-muted)] leading-relaxed">
              No career goals added yet. Set target roles or certifications so generated roadmaps stay aligned.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {goalItems.slice(0, 4).map((goal) => (
                <li
                  key={goal.id}
                  className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-[var(--bg-subtle)]/35 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => onInspectItem(goal)}
                      className="text-[13px] font-medium text-[var(--text-main)] hover:text-[var(--brand-text)] text-left cursor-pointer"
                    >
                      {goal.name}
                    </button>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {[formatStatusLabel(goal.status), formatDateRangeLabel(goal)]
                        .filter(Boolean)
                        .join(' · ') || 'Active target'}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => onOpenEditModal(goal)}>
                    Edit
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Band 3: Confirmed Stack + Experience/Projects/Education */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card variant="default" padding="md" className="lg:col-span-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-[var(--text-main)]">
              Confirmed Skills &amp; Stack
            </h3>
            <div className="flex items-center gap-1.5">
              {totalSkillsCount > 0 && (
                <Button variant="ghost" size="sm" onClick={() => onNavigateSection('skills')}>
                  All ({totalSkillsCount})
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => onOpenAddModal('skill')}>
                <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Add</span>
              </Button>
            </div>
          </div>

          {topSkills.length === 0 ? (
            <p className="text-[13px] text-[var(--text-muted)]">
              No confirmed skills recorded yet. Add entries directly or extract from your resume in Documents.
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
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] text-[12px] border transition-colors cursor-pointer ${
                      isStrong
                        ? 'bg-[var(--brand-soft)] border-[var(--brand-border)] text-[var(--text-main)] hover:border-[var(--brand-accent)]'
                        : 'bg-[var(--bg-page)] border-[var(--border-subtle)] text-[var(--text-main)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="font-medium">{skill.name}</span>
                    {skill.level && (
                      <span className="text-[11px] capitalize text-[var(--brand-text)]">
                        {skill.level}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {(languageItems.length > 0 || knowledgeItems.length > 0) && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-[12px]">
              {languageItems.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)] truncate">
                    Languages: {languageItems.slice(0, 4).map((l) => l.name).join(', ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('languages')}
                    className="font-medium text-[var(--brand-text)] hover:underline shrink-0 cursor-pointer"
                  >
                    View ({languageItems.length})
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
                    className="font-medium text-[var(--brand-text)] hover:underline shrink-0 cursor-pointer"
                  >
                    View ({knowledgeItems.length})
                  </button>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card variant="default" padding="none" className="lg:col-span-7 overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-[var(--text-main)]">
              Experience, Projects &amp; Education
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              {experienceItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('experience')}
                  className="font-medium text-[var(--brand-text)] hover:underline cursor-pointer"
                >
                  Experience ({experienceItems.length})
                </button>
              )}
              {projectItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('projects')}
                  className="font-medium text-[var(--brand-text)] hover:underline cursor-pointer"
                >
                  Projects ({projectItems.length})
                </button>
              )}
              {educationItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('education')}
                  className="font-medium text-[var(--brand-text)] hover:underline cursor-pointer"
                >
                  Education ({educationItems.length})
                </button>
              )}
            </div>
          </div>

          {experienceItems.length === 0 && projectItems.length === 0 && educationItems.length === 0 ? (
            <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-[var(--text-muted)]">
                Add roles, engineering projects, or degrees to ground AI recommendations in your background.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => onOpenAddModal('experience')}>
                  Add experience
                </Button>
                <Button variant="secondary" size="sm" onClick={() => onOpenAddModal('project')}>
                  Add project
                </Button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {[...experienceItems.slice(0, 2), ...projectItems.slice(0, 2), ...educationItems.slice(0, 1)]
                .slice(0, 4)
                .map((entry) => (
                  <li
                    key={entry.id}
                    className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-[var(--bg-subtle)]/35 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectItem(entry)}
                          className="text-[13px] font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left cursor-pointer"
                        >
                          {entry.name}
                        </button>
                        <Badge variant="neutral">
                          {formatCategoryLabel(entry.category)}
                        </Badge>
                        {entry.is_current && (
                          <Badge variant="success">Current</Badge>
                        )}
                      </div>
                      {(entry.organization || entry.role || formatDateRangeLabel(entry)) && (
                        <p className="text-[12px] text-[var(--text-muted)] truncate">
                          {[entry.organization, entry.role, formatDateRangeLabel(entry)]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => onOpenEditModal(entry)}>
                      Edit
                    </Button>
                  </li>
                ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Band 4: Compact Recent Activity Strip */}
      <Card variant="default" padding="none" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-[var(--text-main)]">
            Recent Activity
          </h3>
          <Button variant="ghost" size="sm" onClick={() => onNavigateSection('activity')}>
            Full timeline
          </Button>
        </div>

        <div className="px-5 py-3">
          {intelligence && intelligence.activities.length > 0 ? (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {intelligence.activities.slice(0, 3).map((act, idx) => (
                <li
                  key={act.id ? `ov-act-${act.id}` : `ov-synth-${act.event_type}-${idx}`}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-[13px]"
                >
                  <span className="text-[var(--text-main)] truncate">{act.description}</span>
                  <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                    {formatRelativeDateLabel(act.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : recentActivity.length === 0 ? (
            <p className="text-[13px] text-[var(--text-muted)]">
              Uploads, extractions, and profile updates appear here chronologically.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recentActivity.slice(0, 3).map((item) => (
                <li
                  key={item.id}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-[13px]"
                >
                  <button
                    type="button"
                    onClick={() => onNavigateSection(SECTION_BY_CATEGORY[item.category])}
                    className="text-[var(--text-main)] hover:text-[var(--brand-text)] truncate text-left cursor-pointer"
                  >
                    {item.name} ({formatCategoryLabel(item.category)})
                  </button>
                  <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                    {formatRelativeDateLabel(item.updated_at || item.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}
