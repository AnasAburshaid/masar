'use client';

import React, { useState } from 'react';
import type { ProfileCategory, ProfileItem, SkillLevel } from '@/types/profile';

const CATEGORIES: { label: string; value: ProfileCategory }[] = [
  { label: 'Skill', value: 'skill' },
  { label: 'Technology', value: 'technology' },
  { label: 'Language', value: 'language' },
  { label: 'Experience', value: 'experience' },
  { label: 'Project', value: 'project' },
  { label: 'Knowledge', value: 'knowledge' },
  { label: 'Goal', value: 'goal' },
];

const SKILL_LEVELS: { label: string; value: SkillLevel }[] = [
  { label: 'Beginner', value: 'beginner' },
  { label: 'Intermediate', value: 'intermediate' },
  { label: 'Advanced', value: 'advanced' },
  { label: 'Expert', value: 'expert' },
];

export interface ProfileItemFormValues {
  name: string;
  category: ProfileCategory;
  level: SkillLevel | '';
  description: string;
  duration: string;
  tools_used: string[];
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
  const [customToolInput, setCustomToolInput] = useState('');

  if (!isOpen) return null;

  const isDetailedCategory = category === 'project' || category === 'experience';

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
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg max-h-[86dvh] sm:max-h-[min(680px,calc(100dvh-2rem))] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            {editingItem
              ? `Edit ${editingItem.category === 'project' ? 'Project' : editingItem.category === 'experience' ? 'Experience' : 'Profile Item'}`
              : 'Add to Knowledge Profile'}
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
          <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4 space-y-3.5">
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
                  className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                  Level (Optional)
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as SkillLevel | '')}
                  className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
                >
                  <option value="">Not applicable</option>
                  {SKILL_LEVELS.map((lvl) => (
                    <option key={lvl.value} value={lvl.value}>
                      {lvl.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                {category === 'project'
                  ? 'Project Title'
                  : category === 'experience'
                    ? 'Role / Experience Title'
                    : 'Name'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  category === 'project'
                    ? 'e.g. Distributed Task Queue Engine'
                    : category === 'experience'
                      ? 'e.g. Backend Engineering Intern at Acme'
                      : 'e.g. Python, Docker, Next.js, System Design'
                }
                className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                {isDetailedCategory ? 'Time Spent / Duration' : 'Timeframe / Duration (Optional)'}
              </label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g. 3 weeks, 45 hours, 6 months"
                className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Description {isDetailedCategory ? '' : '(Optional)'}
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  category === 'project'
                    ? 'What did you build, what challenges did you solve, and what was the outcome?'
                    : 'Add brief context or scope details...'
                }
                className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
              />
            </div>

            {isDetailedCategory && (
              <div className="space-y-2.5 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Tools &amp; Skills Used
                </label>

                {availableSkillSuggestions.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      Select from your profile:
                    </span>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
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
                                ? 'bg-teal-600 border-teal-600 text-white dark:bg-teal-500 dark:border-teal-500 dark:text-slate-950'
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
                    className="flex-1 text-xs p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-teal-600"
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
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 cursor-pointer"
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
