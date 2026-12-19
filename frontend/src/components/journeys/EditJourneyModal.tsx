'use client';

import React, { useState } from 'react';
import { journeyService } from '@/services/api/journeys';
import { ApiError } from '@/services/api/errors';
import { parseCommaList, parseLinesToList } from '@/lib/journeyEditHelpers';
import { FullJourney } from '@/types/journey';

interface EditJourneyModalProps {
  journey: FullJourney;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function EditJourneyModal({
  journey,
  onClose,
  onSaved,
}: EditJourneyModalProps) {
  const [title, setTitle] = useState(journey.title);
  const [description, setDescription] = useState(journey.description || '');
  const [estimatedDuration, setEstimatedDuration] = useState(
    journey.estimated_duration || ''
  );
  const [weeklySchedule, setWeeklySchedule] = useState(
    journey.weekly_study_schedule || ''
  );
  const [goalsText, setGoalsText] = useState((journey.goals ?? []).join('\n'));
  const [outcomesText, setOutcomesText] = useState(
    (journey.expected_outcomes ?? []).join('\n')
  );
  const [skillsText, setSkillsText] = useState(
    (journey.target_skills ?? []).join(', ')
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setError('Journey title cannot be empty.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await journeyService.updateJourney(journey.id, {
        title: cleanedTitle,
        description: description.trim(),
        estimated_duration: estimatedDuration.trim(),
        weekly_study_schedule: weeklySchedule.trim(),
        goals: parseLinesToList(goalsText),
        expected_outcomes: parseLinesToList(outcomesText),
        target_skills: parseCommaList(skillsText),
      });
      await onSaved();
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.userMessage : 'Failed to update journey.'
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
            Edit Journey Details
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
                  Journey Title *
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
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                  Estimated Duration
                </label>
                <input
                  type="text"
                  maxLength={150}
                  placeholder="e.g. 8 weeks"
                  value={estimatedDuration}
                  onChange={(e) => setEstimatedDuration(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                  Weekly Study Schedule
                </label>
                <input
                  type="text"
                  maxLength={500}
                  placeholder="e.g. 6 hrs/week"
                  value={weeklySchedule}
                  onChange={(e) => setWeeklySchedule(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Learning Goals (one per line)
              </label>
              <textarea
                rows={3}
                value={goalsText}
                onChange={(e) => setGoalsText(e.target.value)}
                placeholder="Build production APIs&#10;Master relational database indexing"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Expected Outcomes (one per line)
              </label>
              <textarea
                rows={3}
                value={outcomesText}
                onChange={(e) => setOutcomesText(e.target.value)}
                placeholder="Deploy containerized FastAPI service&#10;Pass backend system design interviews"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Target Skills &amp; Technologies (comma-separated)
              </label>
              <input
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Python, FastAPI, PostgreSQL, Docker"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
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
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
