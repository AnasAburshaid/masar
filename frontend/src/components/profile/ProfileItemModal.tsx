'use client';

import React, { useState } from 'react';
import type {
  ProfileCategory,
  ProfileItem,
  ProfileItemStatus,
  SkillLevel,
} from '@/types/profile';

const CATEGORIES: { label: string; value: ProfileCategory }[] = [
  { label: 'Skill', value: 'skill' },
  { label: 'Technology', value: 'technology' },
  { label: 'Experience', value: 'experience' },
  { label: 'Project', value: 'project' },
  { label: 'Education & Certification', value: 'education' },
  { label: 'Language', value: 'language' },
  { label: 'Goal & Interest', value: 'goal' },
  { label: 'Knowledge & Concept', value: 'knowledge' },
];

const SKILL_LEVELS: { label: string; value: SkillLevel }[] = [
  { label: 'Beginner', value: 'beginner' },
  { label: 'Intermediate', value: 'intermediate' },
  { label: 'Advanced', value: 'advanced' },
  { label: 'Expert', value: 'expert' },
];

const STATUS_OPTIONS: { label: string; value: ProfileItemStatus }[] = [
  { label: 'Active', value: 'active' },
  { label: 'In Progress', value: 'in_progress' },
  { label: 'Completed', value: 'completed' },
  { label: 'Paused', value: 'paused' },
];

export interface ProfileItemFormValues {
  name: string;
  category: ProfileCategory;
  level: SkillLevel | '';
  description: string;
  duration: string;
  tools_used: string[];
  organization: string;
  role: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  highlights_text: string;
  status: ProfileItemStatus | '';
}

interface ProfileItemModalProps {
  isOpen: boolean;
  editingItem: ProfileItem | null;
  initialValues: ProfileItemFormValues;
  availableSkillSuggestions: string[];
  modalError: string | null;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (values: ProfileItemFormValues) => Promise<void>;
}

export function ProfileItemModal({
  isOpen,
  editingItem,
  initialValues,
  availableSkillSuggestions,
  modalError,
  isSaving,
  onClose,
  onSubmit,
}: ProfileItemModalProps) {
  const [name, setName] = useState(initialValues.name);
  const [category, setCategory] = useState<ProfileCategory>(initialValues.category);
  const [level, setLevel] = useState<SkillLevel | ''>(initialValues.level);
  const [description, setDescription] = useState(initialValues.description);
  const [duration, setDuration] = useState(initialValues.duration);
  const [toolsUsed, setToolsUsed] = useState<string[]>(initialValues.tools_used);
  const [organization, setOrganization] = useState(initialValues.organization);
  const [role, setRole] = useState(initialValues.role);
  const [startDate, setStartDate] = useState(initialValues.start_date);
  const [endDate, setEndDate] = useState(initialValues.end_date);
  const [isCurrent, setIsCurrent] = useState(initialValues.is_current);
  const [highlightsText, setHighlightsText] = useState(initialValues.highlights_text);
  const [status, setStatus] = useState<ProfileItemStatus | ''>(initialValues.status);
  const [customToolInput, setCustomToolInput] = useState('');

  if (!isOpen) return null;

  const isSkillLike = ['skill', 'technology', 'language', 'knowledge'].includes(category);
  const isTimelineCategory = ['experience', 'project', 'education'].includes(category);
  const showsTools = ['project', 'experience', 'education'].includes(category);
  const showsStatus = category === 'goal' || category === 'education';

  const toggleToolSelection = (toolName: string) => {
    const clean = toolName.trim();
    if (!clean) return;
    setToolsUsed((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return prev.filter((t) => t.toLowerCase() !== clean.toLowerCase());
      }
      return [...prev, clean];
    });
  };

  const handleAddCustomTool = () => {
    const clean = customToolInput.trim();
    if (!clean) return;
    if (!toolsUsed.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setToolsUsed((prev) => [...prev, clean]);
    }
    setCustomToolInput('');
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      name,
      category,
      level,
      description,
      duration,
      tools_used: toolsUsed,
      organization,
      role,
      start_date: startDate,
      end_date: isCurrent ? '' : endDate,
      is_current: isCurrent,
      highlights_text: highlightsText,
      status,
    });
  };

  const nameLabel =
    category === 'experience'
      ? 'Role or Position Title'
      : category === 'project'
        ? 'Project Name'
        : category === 'education'
          ? 'Degree, Program, or Certification Name'
          : category === 'goal'
            ? 'Goal Title'
            : category === 'language'
              ? 'Language'
              : 'Skill / Technology Name';

  const namePlaceholder =
    category === 'experience'
      ? 'e.g. Backend Engineering Intern'
      : category === 'project'
        ? 'e.g. Distributed Task Queue Engine'
        : category === 'education'
          ? 'e.g. B.Sc. Computer Science or AWS SAA'
          : category === 'goal'
            ? 'e.g. Master Kubernetes & Cloud Observability'
            : category === 'language'
              ? 'e.g. Python, SQL, Arabic, English'
              : 'e.g. FastAPI, Distributed Systems, PostgreSQL';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            {editingItem ? `Edit ${editingItem.name}` : 'Add to Knowledge Profile'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] transition-colors cursor-pointer shrink-0"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
            {modalError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs"
              >
                {modalError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProfileCategory)}
                  className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              {isSkillLike ? (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Proficiency Level
                  </label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as SkillLevel | '')}
                    className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                  >
                    <option value="">Not specified</option>
                    {SKILL_LEVELS.map((lvl) => (
                      <option key={lvl.value} value={lvl.value}>
                        {lvl.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : showsStatus ? (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProfileItemStatus | '')}
                    className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                  >
                    <option value="">Not specified</option>
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Organization / Client (Optional)
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={category === 'experience' ? 'e.g. Acme Cloud' : 'e.g. Personal / Team'}
                    className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                {nameLabel}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={namePlaceholder}
                className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
              />
            </div>

            {/* Category-Specific Structured Context */}
            {category === 'education' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Institution / Issuer
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="e.g. University of Jordan, AWS"
                    className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Qualification / Field
                  </label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. Bachelor Degree / Associate"
                    className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                  />
                </div>
              </div>
            )}

            {(category === 'project' || category === 'experience' || isSkillLike) && (
              <div className={isSkillLike ? 'grid grid-cols-1 sm:grid-cols-2 gap-3.5' : ''}>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    {category === 'project'
                      ? 'Your Role'
                      : category === 'experience'
                        ? 'Team / Specialization (Optional)'
                        : 'Related Area / Category Context (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder={
                      category === 'project'
                        ? 'e.g. Backend Architect, Solo Builder'
                        : category === 'experience'
                          ? 'e.g. Platform Team'
                          : 'e.g. Backend APIs, Database Tuning'
                    }
                    className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                  />
                </div>

                {isSkillLike && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                      Usage Timeline / Status (Optional)
                    </label>
                    <select
                      value={status}
                      onChange={(e) => {
                        const nextVal = e.target.value as ProfileItemStatus | '';
                        setStatus(nextVal);
                        setIsCurrent(nextVal === 'active' || nextVal === 'in_progress');
                      }}
                      className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                    >
                      <option value="">Default (Ongoing)</option>
                      <option value="active">Active / Primary focus</option>
                      <option value="in_progress">Currently learning</option>
                      <option value="completed">Historical / Previously used</option>
                      <option value="paused">Paused</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {isTimelineCategory && (
              <div className="space-y-3 p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)]">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                      Start Date
                    </label>
                    <input
                      type="text"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      placeholder="e.g. Mar 2026"
                      className="w-full text-xs p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--brand-accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                      End Date
                    </label>
                    <input
                      type="text"
                      value={isCurrent ? 'Present' : endDate}
                      disabled={isCurrent}
                      onChange={(e) => setEndDate(e.target.value)}
                      placeholder="e.g. Jun 2026"
                      className="w-full text-xs p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] disabled:opacity-60 focus:outline-none focus:border-[var(--brand-accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                      Duration
                    </label>
                    <input
                      type="text"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      placeholder="e.g. 3 months"
                      className="w-full text-xs p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--brand-accent)]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isCurrent}
                    onChange={(e) => setIsCurrent(e.target.checked)}
                    className="rounded border-[var(--border-strong)] accent-[var(--brand-accent)] text-[var(--brand-accent)] focus:ring-[var(--brand-soft)]"
                  />
                  <span>
                    {category === 'experience'
                      ? 'I currently work here'
                      : category === 'education'
                        ? 'Currently enrolled / studying'
                        : 'Active / ongoing project'}
                  </span>
                </label>
              </div>
            )}

            {category === 'goal' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Target Timeframe
                  </label>
                  <input
                    type="text"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    placeholder="e.g. Q3 2026, Next 8 weeks"
                    className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isCurrent}
                      onChange={(e) => setIsCurrent(e.target.checked)}
                      className="rounded border-[var(--border-strong)] accent-[var(--brand-accent)] text-[var(--brand-accent)] focus:ring-[var(--brand-soft)]"
                    />
                    <span>Primary active focus</span>
                  </label>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                {category === 'goal'
                  ? 'Goal Motivation & Context'
                  : category === 'experience' || category === 'project'
                    ? 'Overview / Summary'
                    : 'Context & Notes (Optional)'}
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  category === 'project'
                    ? 'What problem did this solve, and how was it architected?'
                    : category === 'experience'
                      ? 'Summarize your scope and team impact...'
                      : category === 'goal'
                        ? 'Why this matters for your career roadmap...'
                        : 'How or where you apply this skill...'
                }
                className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
              />
            </div>

            {!isSkillLike && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                  {category === 'experience'
                    ? 'Responsibilities & Achievements (One per line)'
                    : category === 'project'
                      ? 'Key Contributions (One per line)'
                      : category === 'goal'
                        ? 'Key Milestones (One per line)'
                        : 'Coursework / Highlights (One per line)'}
                </label>
                <textarea
                  rows={3}
                  value={highlightsText}
                  onChange={(e) => setHighlightsText(e.target.value)}
                  placeholder="Enter one bullet point per line..."
                  className="w-full text-xs p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                />
              </div>
            )}

            {showsTools && (
              <div className="space-y-2.5 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Technologies &amp; Tools Used
                </label>

                {availableSkillSuggestions.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      Quick select from your profile:
                    </span>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                      {availableSkillSuggestions.map((skillName) => {
                        const selected = toolsUsed.some(
                          (t) => t.toLowerCase() === skillName.toLowerCase()
                        );
                        return (
                          <button
                            key={skillName}
                            type="button"
                            onClick={() => toggleToolSelection(skillName)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[var(--brand-accent)] border-[var(--brand-accent)] text-white dark:bg-[var(--brand-accent)] dark:border-[var(--brand-highlight)] dark:text-white'
                                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                            }`}
                          >
                            {selected ? `${skillName} (Selected)` : `+ ${skillName}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={customToolInput}
                    onChange={(e) => setCustomToolInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomTool();
                      }
                    }}
                    placeholder="Add tool (e.g. Redis, Docker)"
                    className="flex-1 text-xs p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--brand-accent)]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomTool}
                    className="px-3 py-2 text-xs font-medium rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)] text-[var(--text-main)] cursor-pointer"
                  >
                    Add tool
                  </button>
                </div>

                {toolsUsed.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {toolsUsed.map((tool) => (
                      <span
                        key={tool}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      >
                        {tool}
                        <button
                          type="button"
                          onClick={() => toggleToolSelection(tool)}
                          aria-label={`Remove ${tool}`}
                          className="hover:opacity-75 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !name.trim()}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] disabled:opacity-50 cursor-pointer"
            >
              {isSaving
                ? 'Saving...'
                : editingItem
                  ? 'Save changes'
                  : 'Add to profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
