'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { documentService } from '@/services/api/documents';
import { journeyService } from '@/services/api/journeys';
import { progressService } from '@/services/api/progress';
import { Journey } from '@/types/journey';
import { JourneyProgress } from '@/types/progress';
import { ApiError } from '@/services/api/errors';

function JourneysContent() {
  const router = useRouter();
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [progressByJourney, setProgressByJourney] = useState<Record<number, JourneyProgress>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modal states
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importInstructions, setImportInstructions] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [editingJourney, setEditingJourney] = useState<Journey | null>(null);
  const [deletingJourney, setDeletingJourney] = useState<Journey | null>(null);

  // Form states
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadJourneys = useCallback(async () => {
    setErrorMessage(null);
    try {
      const data = await journeyService.listJourneys();
      setJourneys(data);

      const entries = await Promise.all(
        data.map(async (j) => {
          const p = await progressService.getJourneyProgress(j.id).catch(() => null);
          return [j.id, p] as const;
        })
      );
      const map: Record<number, JourneyProgress> = {};
      for (const [id, p] of entries) {
        if (p) map[id] = p;
      }
      setProgressByJourney(map);
    } catch (err: unknown) {
      setErrorMessage(err instanceof ApiError ? err.userMessage : 'Failed to load journeys.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function initLoad() {
      try {
        const data = await journeyService.listJourneys();
        if (isCancelled) return;
        setJourneys(data);

        const entries = await Promise.all(
          data.map(async (j) => {
            const p = await progressService.getJourneyProgress(j.id).catch(() => null);
            return [j.id, p] as const;
          })
        );
        if (isCancelled) return;
        const map: Record<number, JourneyProgress> = {};
        for (const [id, p] of entries) {
          if (p) map[id] = p;
        }
        setProgressByJourney(map);
      } catch (err: unknown) {
        if (!isCancelled) {
          setErrorMessage(err instanceof ApiError ? err.userMessage : 'Failed to load journeys.');
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    initLoad();
    return () => {
      isCancelled = true;
    };
  }, []);

  const openCreateModal = () => {
    setFormTitle('');
    setFormDescription('');
    setFormError(null);
    setIsCreateOpen(true);
  };

  const openEditModal = (journey: Journey) => {
    setEditingJourney(journey);
    setFormTitle(journey.title);
    setFormDescription(journey.description || '');
    setFormError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError('Journey title is required.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      await journeyService.createJourney({
        title: formTitle.trim(),
        description: formDescription.trim(),
      });
      setIsCreateOpen(false);
      await loadJourneys();
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.userMessage : 'Failed to create journey.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJourney) return;
    if (!formTitle.trim()) {
      setFormError('Journey title is required.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      await journeyService.updateJourney(editingJourney.id, {
        title: formTitle.trim(),
        description: formDescription.trim(),
      });
      setEditingJourney(null);
      await loadJourneys();
    } catch (err: unknown) {
      setFormError(err instanceof ApiError ? err.userMessage : 'Failed to update journey.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingJourney) return;
    setIsSubmitting(true);
    try {
      await journeyService.deleteJourney(deletingJourney.id);
      setDeletingJourney(null);
      await loadJourneys();
    } catch (err: unknown) {
      setErrorMessage(err instanceof ApiError ? err.userMessage : 'Failed to delete journey.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-main)]">
            Learning Journeys
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Structured roadmaps organized into sections, topics, and study notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setImportFile(null);
              setImportInstructions('');
              setImportError(null);
              setIsImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            <span>Import PDF</span>
          </button>
          <Link
            href="/chat"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
            <span>Plan with AI</span>
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M12 4v16m8-8H4" />
            </svg>
            <span>New Journey</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Loading journeys">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 animate-pulse"
            >
              <div className="h-5 w-2/3 rounded-md bg-[var(--bg-subtle)]" />
              <div className="space-y-2">
                <div className="h-3.5 w-full rounded bg-[var(--bg-subtle)]" />
                <div className="h-3.5 w-4/5 rounded bg-[var(--bg-subtle)]" />
              </div>
              <div className="pt-4 border-t border-[var(--border-subtle)] flex justify-between">
                <div className="h-4 w-24 rounded bg-[var(--bg-subtle)]" />
                <div className="h-4 w-14 rounded bg-[var(--bg-subtle)]" />
              </div>
            </div>
          ))}
        </div>
      ) : journeys.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-12 text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-500/15 border border-teal-200/70 dark:border-teal-500/25 flex items-center justify-center text-teal-600 dark:text-teal-400">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--text-main)]">
              Create your first learning journey
            </h2>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
              Break a technical goal into sections, topics, and study notes, or let AI Mentor build a roadmap for you.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 transition-colors cursor-pointer"
            >
              Create Journey
            </button>
            <Link
              href="/chat"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 transition-colors"
            >
              Ask AI Mentor
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {journeys.map((journey) => {
            const p = progressByJourney[journey.id];
            const totalTopics = p?.total_topics ?? 0;
            const completedTopics = p?.completed_topics ?? 0;
            const rawPct =
              p && typeof p.detailed_percentage === 'number'
                ? p.detailed_percentage
                : p?.percentage ?? 0;
            const percentage = Math.round(rawPct);
            const isComplete = Boolean(p && totalTopics > 0 && p.is_complete);
            const isInProgress = Boolean(p && (completedTopics > 0 || percentage > 0) && !isComplete);

            return (
              <div
                key={journey.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-5 hover:border-teal-500/45 transition-colors duration-150"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <Link
                      href={`/journeys/${journey.id}`}
                      className="text-base font-semibold leading-snug text-[var(--text-main)] hover:text-teal-600 dark:hover:text-teal-400 transition-colors break-words"
                    >
                      {journey.title}
                    </Link>
                    <span
                      className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        isComplete
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : isInProgress
                            ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                      }`}
                    >
                      {isComplete ? 'Done' : isInProgress ? 'Active' : 'New'}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                    {journey.description || 'No description added yet.'}
                  </p>

                  {(journey.estimated_duration || (journey.target_skills?.length ?? 0) > 0) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)] pt-0.5">
                      {journey.estimated_duration && (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-main)] font-medium">
                          {journey.estimated_duration}
                        </span>
                      )}
                      {(journey.target_skills?.length ?? 0) > 0 && (
                        <span className="truncate">
                          {journey.target_skills!.slice(0, 3).join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-3.5">
                  {/* Inline Progress Summary */}
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${
                          isComplete
                            ? 'bg-emerald-500'
                            : isInProgress
                              ? 'bg-sky-500'
                              : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                      <span>
                        {totalTopics > 0
                          ? `${completedTopics} / ${totalTopics} topics`
                          : 'No topics yet'}
                      </span>
                      <span className="font-semibold text-[var(--text-main)]">
                        {totalTopics > 0 ? `${percentage}%` : '0%'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                    <Link
                      href={`/journeys/${journey.id}`}
                      className="font-semibold text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Open roadmap</span>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(journey)}
                        className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors cursor-pointer"
                        title="Edit journey"
                        aria-label={`Edit ${journey.title}`}
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingJourney(journey)}
                        className="p-1.5 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                        title="Delete journey"
                        aria-label={`Delete ${journey.title}`}
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {(isCreateOpen || editingJourney) && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsCreateOpen(false);
              setEditingJourney(null);
            }
          }}
        >
          <div className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
            <div className="shrink-0 px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-main)]">
                  {editingJourney ? 'Edit Learning Journey' : 'Create Learning Journey'}
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  {editingJourney
                    ? 'Update the title or focus description.'
                    : 'Set a clear target title and optional cadence.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCreateOpen(false);
                  setEditingJourney(null);
                }}
                aria-label="Close modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] transition-colors cursor-pointer shrink-0"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form
              onSubmit={editingJourney ? handleUpdate : handleCreate}
              className="flex flex-col flex-1 min-h-0 overflow-hidden"
            >
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
                {formError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300"
                  >
                    {formError}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[var(--text-main)]">
                      Journey Title *
                    </label>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {formTitle.length}/100
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Distributed Systems in Go"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Description (Optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Key goals, architecture patterns, and learning objectives..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600 resize-none"
                  />
                </div>
              </div>

              <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateOpen(false);
                    setEditingJourney(null);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !formTitle.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : editingJourney
                      ? 'Save Changes'
                      : 'Create Roadmap'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingJourney && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingJourney(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </div>
              <button
                type="button"
                onClick={() => setDeletingJourney(null)}
                aria-label="Close modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div>
              <h3 className="text-base font-semibold text-[var(--text-main)]">Delete Journey?</h3>
              <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed break-words">
                Are you sure you want to delete{' '}
                <strong className="text-[var(--text-main)]">&ldquo;{deletingJourney.title}&rdquo;</strong>?
                This permanently removes all its sections, topics, and study notes.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingJourney(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50 transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
              >
                {isSubmitting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Roadmap PDF / Document Modal */}
      {isImportOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isImporting) setIsImportOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-[var(--text-main)]">
                Import Roadmap Document
              </h3>
              <button
                type="button"
                disabled={isImporting}
                onClick={() => setIsImportOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-main)] cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!importFile) {
                  setImportError('Please select a PDF, TXT, or Markdown roadmap file.');
                  return;
                }
                setIsImporting(true);
                setImportError(null);
                try {
                  const uploaded = await documentService.uploadDocument(importFile);
                  const created = await journeyService.generateFromDocument(
                    uploaded.id,
                    importInstructions.trim()
                  );
                  setIsImportOpen(false);
                  router.push(`/journeys/${created.id}`);
                } catch (err: unknown) {
                  setImportError(
                    err instanceof ApiError
                      ? err.userMessage
                      : 'Failed to import and generate journey from document.'
                  );
                } finally {
                  setIsImporting(false);
                }
              }}
              className="p-6 space-y-4"
            >
              {importError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
                  {importError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] mb-1.5">
                  Roadmap File (.pdf, .md, .txt) *
                </label>
                <input
                  type="file"
                  accept=".pdf,.md,.markdown,.txt"
                  onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs text-[var(--text-muted)] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-teal-600 file:text-white hover:file:bg-teal-700 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                  Optional Guidance
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={importInstructions}
                  onChange={(e) => setImportInstructions(e.target.value)}
                  placeholder="e.g. Keep weekly pacing and emphasize practical capstone deliverables"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => setIsImportOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isImporting || !importFile}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isImporting ? 'Generating Journey...' : 'Generate Journey'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function JourneysPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <JourneysContent />
      </AppLayout>
    </ProtectedRoute>
  );
}
