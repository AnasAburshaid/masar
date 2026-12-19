'use client';

import React, { useState } from 'react';
import { sectionService } from '@/services/api/sections';
import { ApiError } from '@/services/api/errors';
import { parseLinesToList } from '@/lib/journeyEditHelpers';
import { FullSection } from '@/types/journey';

interface EditPhaseModalProps {
  journeyId: number;
  defaultOrder: number;
  section?: FullSection | null;
  onClose: () => void;
  onSaved: (createdSectionId?: number) => Promise<void>;
}

export function EditPhaseModal({
  journeyId,
  defaultOrder,
  section,
  onClose,
  onSaved,
}: EditPhaseModalProps) {
  const [title, setTitle] = useState(section?.title ?? '');
  const [duration, setDuration] = useState(section?.duration ?? '');
  const [whyItMatters, setWhyItMatters] = useState(section?.why_it_matters ?? '');
  const [objectivesText, setObjectivesText] = useState(
    (section?.learning_objectives ?? []).join('\n')
  );
  const [prioritiesText, setPrioritiesText] = useState(
    (section?.recommended_priorities ?? []).join('\n')
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setError('Phase title cannot be empty.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      if (section) {
        await sectionService.updateSection(section.id, {
          title: cleanedTitle,
          duration: duration.trim(),
          why_it_matters: whyItMatters.trim(),
          learning_objectives: parseLinesToList(objectivesText),
          recommended_priorities: parseLinesToList(prioritiesText),
        });
        await onSaved();
      } else {
        const created = await sectionService.createSection({
          journey_id: journeyId,
          title: cleanedTitle,
          order: defaultOrder,
          duration: duration.trim(),
          why_it_matters: whyItMatters.trim(),
          learning_objectives: parseLinesToList(objectivesText),
          recommended_priorities: parseLinesToList(prioritiesText),
        });
        await onSaved(created.id);
      }
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.userMessage : 'Failed to save phase.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
        <div className="shrink-0 px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            {section ? 'Edit Phase' : 'Create Phase'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-main)] cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
            {error && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[var(--text-main)]">
                  Phase Title *
                </label>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {title.length}/100
                </span>
              </div>
              <input
                type="text"
                required
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Phase 1: Core Foundations"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Duration or Week Range
              </label>
              <input
                type="text"
                maxLength={150}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g. Weeks 1-3"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Phase Explanation / Why It Matters
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={whyItMatters}
                onChange={(e) => setWhyItMatters(e.target.value)}
                placeholder="Explain why this phase is important and what skills it unlocks..."
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Phase Learning Objectives (one per line)
              </label>
              <textarea
                rows={3}
                value={objectivesText}
                onChange={(e) => setObjectivesText(e.target.value)}
                placeholder="Separate business logic from storage adapters&#10;Write strict unit tests for entities"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Recommended Priorities (one per line)
              </label>
              <textarea
                rows={2}
                value={prioritiesText}
                onChange={(e) => setPrioritiesText(e.target.value)}
                placeholder="Focus on core interfaces before optimizing SQL queries"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
              />
            </div>
          </div>

          <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !title.trim()}
              className="px-4 py-2 rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? 'Saving...' : section ? 'Save Phase' : 'Add Phase'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
