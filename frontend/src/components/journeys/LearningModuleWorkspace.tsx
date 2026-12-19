'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { objectiveService } from '@/services/api/objectives';
import { topicService } from '@/services/api/topics';
import { ApiError } from '@/services/api/errors';
import { computeReorderUpdates, getDestructiveConfirmMessage } from '@/lib/journeyEditHelpers';
import { sortObjectives } from '@/lib/phaseWorkspaceHelpers';
import { FullTopicItem, LearningObjective } from '@/types/journey';
import { TopicNotesPanel } from './TopicNotesPanel';

interface LearningModuleWorkspaceProps {
  journeyId: number;
  item: FullTopicItem;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onEditItem?: () => void;
}

export function LearningModuleWorkspace({
  journeyId,
  item,
  onRefresh,
  onError,
  onEditItem,
}: LearningModuleWorkspaceProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isAddingObjective, setIsAddingObjective] = useState(false);
  const [newObjectiveText, setNewObjectiveText] = useState('');
  const [editingObjectiveId, setEditingObjectiveId] = useState<number | null>(null);
  const [editingObjectiveText, setEditingObjectiveText] = useState('');

  const objectives = sortObjectives(item.objectives || []);
  const pct = Math.round(item.progress.percentage);
  const completedCount = item.progress.completed_items;
  const totalCount = item.progress.total_items;

  const handleToggleObjective = async (objectiveId: number) => {
    setBusyKey(`obj-${objectiveId}`);
    try {
      await objectiveService.toggle(objectiveId);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to toggle objective.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateObjective = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newObjectiveText.trim();
    if (!trimmed) return;
    setBusyKey('create-obj');
    try {
      await objectiveService.createForTopic(item.id, {
        description: trimmed,
        order: objectives.length + 1,
      });
      setNewObjectiveText('');
      setIsAddingObjective(false);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to add learning objective.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteObjective = async (obj: LearningObjective) => {
    if (
      obj.is_completed &&
      !confirm(
        getDestructiveConfirmMessage('completed objective', obj.description, 1, 'completed checkpoint')
      )
    ) {
      return;
    }
    setBusyKey(`del-obj-${obj.id}`);
    try {
      await objectiveService.delete(obj.id);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to remove objective.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveObjectiveEdit = async (objectiveId: number) => {
    const cleaned = editingObjectiveText.trim();
    if (!cleaned) return;
    setBusyKey(`edit-obj-${objectiveId}`);
    try {
      await objectiveService.update(objectiveId, { description: cleaned });
      setEditingObjectiveId(null);
      setEditingObjectiveText('');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to update objective.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleMoveObjective = async (idx: number, direction: 'up' | 'down') => {
    const updates = computeReorderUpdates(objectives, idx, direction);
    if (updates.length === 0) return;
    setBusyKey('reorder-obj');
    try {
      for (const u of updates) {
        await objectiveService.update(u.id, { order: u.order });
      }
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to reorder objectives.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleTopicDirect = async () => {
    setBusyKey('topic-toggle');
    try {
      if (item.is_completed) {
        await topicService.markPending(item.id);
      } else {
        await topicService.markCompleted(item.id);
      }
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to update completion status.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-6">
      {/* Header */}
      <div className="space-y-3 pb-5 border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand-text)] text-[11px] font-semibold">
              {item.item_type === 'module' ? 'Learning module' : 'Study topic'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                item.is_completed
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {item.is_completed ? 'Completed' : 'In progress'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onEditItem && (
              <button
                type="button"
                onClick={onEditItem}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
              >
                Edit
              </button>
            )}
            <Link
              href={`/topics/${item.id}/assessment?journeyId=${journeyId}`}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--brand-border)] text-xs font-medium text-[var(--text-main)] transition-colors"
            >
              Assess Module
            </Link>
            {item.is_completed && (
              <Link
                href={`/revision?targetType=topic&targetId=${item.id}`}
                className="px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-medium text-emerald-800 dark:text-emerald-300 transition-colors"
              >
                Revise Topic
              </Link>
            )}
            <button
              type="button"
              disabled={busyKey === 'topic-toggle'}
              onClick={() => void handleToggleTopicDirect()}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                item.is_completed
                  ? 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  : 'bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)]'
              }`}
            >
              {item.is_completed ? 'Reopen' : 'Mark Complete'}
            </button>
          </div>
        </div>

        <h2 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)] leading-snug break-words">
          {item.title}
        </h2>

        {item.description && (
          <p className="text-sm text-[var(--text-muted)] leading-relaxed whitespace-pre-wrap">
            {item.description}
          </p>
        )}

        {/* Item Progress */}
        <div className="pt-2 space-y-1.5">
          <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${
                item.is_completed ? 'bg-emerald-500' : 'bg-[var(--brand-highlight)]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
            <span>
              {item.progress.uses_child_items
                ? `${completedCount} of ${totalCount} learning objectives completed`
                : item.is_completed
                  ? 'Completed'
                  : 'Not completed yet'}
            </span>
            <span className="font-semibold text-[var(--text-main)]">{pct}%</span>
          </div>
        </div>
      </div>

      {/* Interactive Learning Objectives Checklist */}
      <section aria-label="Learning objectives checklist" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Learning Objectives ({objectives.filter((o) => o.is_completed).length}/{objectives.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Check off each concept independently as you master it.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsAddingObjective((prev) => !prev)}
            className="text-xs font-semibold text-[var(--brand-text)] hover:underline cursor-pointer shrink-0"
          >
            {isAddingObjective ? 'Cancel' : '+ Add Objective'}
          </button>
        </div>

        {objectives.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-xs text-[var(--text-muted)]">
            No individual objectives added yet. You can add objectives above or mark this topic complete directly.
          </div>
        ) : (
          <ul className="space-y-2">
            {objectives.map((obj, idx) => (
              <li
                key={obj.id}
                className={`rounded-xl border p-3.5 transition-colors ${
                  obj.is_completed
                    ? 'bg-emerald-500/6 border-emerald-500/25'
                    : 'bg-[var(--bg-page)]/60 border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                {editingObjectiveId === obj.id ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={1000}
                      value={editingObjectiveText}
                      onChange={(e) => setEditingObjectiveText(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingObjectiveId(null);
                          setEditingObjectiveText('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `edit-obj-${obj.id}` || !editingObjectiveText.trim()}
                        onClick={() => void handleSaveObjectiveEdit(obj.id)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--brand-accent)] text-[var(--brand-on-accent)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={obj.is_completed}
                        disabled={busyKey === `obj-${obj.id}`}
                        onChange={() => void handleToggleObjective(obj.id)}
                        className="mt-0.5 w-4 h-4 rounded accent-[var(--brand-accent)] text-[var(--brand-accent)] bg-[var(--bg-surface)] border-[var(--border-strong)] focus:ring-[var(--brand-soft)] cursor-pointer shrink-0"
                      />
                      <span
                        className={`text-xs sm:text-sm leading-relaxed break-words ${
                          obj.is_completed
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-main)]'
                        }`}
                      >
                        {obj.description}
                      </span>
                    </label>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || busyKey === 'reorder-obj'}
                        onClick={() => void handleMoveObjective(idx, 'up')}
                        aria-label={`Move objective up`}
                        title="Move up"
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={idx === objectives.length - 1 || busyKey === 'reorder-obj'}
                        onClick={() => void handleMoveObjective(idx, 'down')}
                        aria-label={`Move objective down`}
                        title="Move down"
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingObjectiveId(obj.id);
                          setEditingObjectiveText(obj.description);
                        }}
                        aria-label={`Edit objective "${obj.description}"`}
                        title="Edit objective"
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `del-obj-${obj.id}`}
                        onClick={() => void handleDeleteObjective(obj)}
                        aria-label={`Delete objective "${obj.description}"`}
                        title="Remove objective"
                        className="p-1 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {isAddingObjective && (
          <form onSubmit={(e) => void handleCreateObjective(e)} className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              autoFocus
              required
              maxLength={1000}
              value={newObjectiveText}
              onChange={(e) => setNewObjectiveText(e.target.value)}
              placeholder="e.g. Explain how MVCC prevents dirty reads in PostgreSQL"
              className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
            />
            <button
              type="submit"
              disabled={busyKey === 'create-obj' || !newObjectiveText.trim()}
              className="px-4 py-2 rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
            >
              {busyKey === 'create-obj' ? 'Adding...' : 'Add Objective'}
            </button>
          </form>
        )}
      </section>

      {/* Topic Study Notes */}
      <TopicNotesPanel
        topicId={item.id}
        notes={item.notes || []}
        onChanged={onRefresh}
        onError={onError}
      />
    </div>
  );
}
