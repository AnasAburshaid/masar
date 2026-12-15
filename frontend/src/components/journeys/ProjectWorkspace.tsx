'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { requirementService } from '@/services/api/requirements';
import { topicService } from '@/services/api/topics';
import { ApiError } from '@/services/api/errors';
import { computeReorderUpdates, getDestructiveConfirmMessage } from '@/lib/journeyEditHelpers';
import { splitProjectRequirements } from '@/lib/phaseWorkspaceHelpers';
import { FullTopicItem, ProjectRequirement, ProjectRequirementType } from '@/types/journey';
import { TopicNotesPanel } from './TopicNotesPanel';

interface ProjectWorkspaceProps {
  journeyId: number;
  item: FullTopicItem;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onEditItem?: () => void;
}

export function ProjectWorkspace({
  journeyId,
  item,
  onRefresh,
  onError,
  onEditItem,
}: ProjectWorkspaceProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<ProjectRequirementType>('requirement');
  const [editingReqId, setEditingReqId] = useState<number | null>(null);
  const [editingReqDesc, setEditingReqDesc] = useState('');
  const [editingReqType, setEditingReqType] = useState<ProjectRequirementType>('requirement');

  const { requirements, deliverables } = splitProjectRequirements(item.requirements || []);
  const totalTracked = requirements.length + deliverables.length;
  const completedTracked =
    requirements.filter((r) => r.is_completed).length +
    deliverables.filter((d) => d.is_completed).length;
  const pct = Math.round(item.progress.percentage);

  const technologies = item.project_details?.technologies ?? [];
  const projectObjectives = item.project_details?.objectives ?? [];
  const staticDeliverables = item.project_details?.deliverables ?? [];
  const projectDescription = item.project_details?.description || item.description || '';

  const handleToggleRequirement = async (reqId: number) => {
    setBusyKey(`req-${reqId}`);
    try {
      await requirementService.toggle(reqId);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to toggle project requirement.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newDesc.trim();
    if (!cleaned) return;
    setBusyKey('create-req');
    try {
      await requirementService.createForTopic(item.id, {
        description: cleaned,
        requirement_type: newType,
        order: totalTracked + 1,
      });
      setNewDesc('');
      setIsAdding(false);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to add project requirement.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteRequirement = async (req: ProjectRequirement) => {
    if (
      req.is_completed &&
      !confirm(
        getDestructiveConfirmMessage(
          req.requirement_type === 'deliverable' ? 'completed deliverable' : 'completed requirement',
          req.description,
          1,
          'completed checkpoint'
        )
      )
    ) {
      return;
    }
    setBusyKey(`del-req-${req.id}`);
    try {
      await requirementService.delete(req.id);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to delete requirement.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveRequirementEdit = async (reqId: number) => {
    const cleaned = editingReqDesc.trim();
    if (!cleaned) return;
    setBusyKey(`edit-req-${reqId}`);
    try {
      await requirementService.update(reqId, {
        description: cleaned,
        requirement_type: editingReqType,
      });
      setEditingReqId(null);
      setEditingReqDesc('');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to update requirement.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleMoveRequirement = async (
    entries: ProjectRequirement[],
    idx: number,
    direction: 'up' | 'down'
  ) => {
    const updates = computeReorderUpdates(entries, idx, direction);
    if (updates.length === 0) return;
    setBusyKey('reorder-req');
    try {
      await Promise.all(
        updates.map((u) => requirementService.update(u.id, { order: u.order }))
      );
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to reorder requirements.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleProjectDirect = async () => {
    setBusyKey('project-toggle');
    try {
      if (item.is_completed) {
        await topicService.markPending(item.id);
      } else {
        await topicService.markCompleted(item.id);
      }
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to update project status.');
    } finally {
      setBusyKey(null);
    }
  };

  const renderChecklistSection = (
    heading: string,
    entries: typeof requirements,
    emptyText: string
  ) => (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-[var(--text-main)]">
        {heading} ({entries.filter((e) => e.is_completed).length}/{entries.length})
      </h3>
      {entries.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {entries.map((req, idx) => (
            <li
              key={req.id}
              className={`rounded-xl border p-3.5 transition-colors ${
                req.is_completed
                  ? 'bg-emerald-500/6 border-emerald-500/25'
                  : 'bg-[var(--bg-page)]/60 border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              {editingReqId === req.id ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={editingReqType}
                    onChange={(e) => setEditingReqType(e.target.value as ProjectRequirementType)}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                  >
                    <option value="requirement">Requirement</option>
                    <option value="deliverable">Deliverable</option>
                  </select>
                  <input
                    type="text"
                    maxLength={1000}
                    value={editingReqDesc}
                    onChange={(e) => setEditingReqDesc(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReqId(null);
                        setEditingReqDesc('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `edit-req-${req.id}` || !editingReqDesc.trim()}
                      onClick={() => void handleSaveRequirementEdit(req.id)}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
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
                      checked={req.is_completed}
                      disabled={busyKey === `req-${req.id}`}
                      onChange={() => void handleToggleRequirement(req.id)}
                      className="mt-0.5 w-4 h-4 rounded text-amber-600 bg-[var(--bg-surface)] border-[var(--border-strong)] focus:ring-amber-500 cursor-pointer shrink-0"
                    />
                    <span
                      className={`text-xs sm:text-sm leading-relaxed break-words ${
                        req.is_completed
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-main)]'
                      }`}
                    >
                      {req.description}
                    </span>
                  </label>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0 || busyKey === 'reorder-req'}
                      onClick={() => void handleMoveRequirement(entries, idx, 'up')}
                      aria-label="Move item up"
                      title="Move up"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      disabled={idx === entries.length - 1 || busyKey === 'reorder-req'}
                      onClick={() => void handleMoveRequirement(entries, idx, 'down')}
                      aria-label="Move item down"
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
                        setEditingReqId(req.id);
                        setEditingReqDesc(req.description);
                        setEditingReqType(req.requirement_type);
                      }}
                      aria-label={`Edit "${req.description}"`}
                      title="Edit"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `del-req-${req.id}`}
                      onClick={() => void handleDeleteRequirement(req)}
                      aria-label={`Remove "${req.description}"`}
                      title="Remove"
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
    </div>
  );

  return (
    <div className="rounded-2xl border border-amber-500/35 bg-[var(--bg-surface)] overflow-hidden">
      {/* Dedicated Practical Project Header */}
      <div className="p-5 sm:p-6 bg-gradient-to-br from-amber-500/8 via-[var(--bg-surface)] to-teal-500/5 border-b border-[var(--border-subtle)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-semibold">
              Practical project
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                item.is_completed
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {item.is_completed ? 'Shipped / Complete' : 'In progress'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onEditItem && (
              <button
                type="button"
                onClick={onEditItem}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
              >
                Edit Project
              </button>
            )}
            <Link
              href={`/topics/${item.id}/assessment?journeyId=${journeyId}`}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-amber-500/50 text-xs font-medium text-[var(--text-main)] transition-colors"
            >
              Assess Project Knowledge
            </Link>
            {item.is_completed && (
              <Link
                href={`/revision?targetType=topic&targetId=${item.id}`}
                className="px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-xs font-medium text-emerald-800 dark:text-emerald-300"
              >
                Revise
              </Link>
            )}
            <button
              type="button"
              disabled={busyKey === 'project-toggle'}
              onClick={() => void handleToggleProjectDirect()}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                item.is_completed
                  ? 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                  : 'bg-amber-600 hover:bg-amber-700 text-white'
              }`}
            >
              {item.is_completed ? 'Reopen Project' : 'Mark Project Complete'}
            </button>
          </div>
        </div>

        <h2 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)] leading-snug break-words">
          {item.title}
        </h2>

        {projectDescription && (
          <p className="text-sm text-[var(--text-muted)] leading-relaxed whitespace-pre-wrap">
            {projectDescription}
          </p>
        )}

        {technologies.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-[var(--text-muted)]">Stack &amp; tools:</span>
            {technologies.map((tech) => (
              <span
                key={tech}
                className="px-2.5 py-0.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-main)]"
              >
                {tech}
              </span>
            ))}
          </div>
        )}

        <div className="pt-2 space-y-1.5">
          <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${
                item.is_completed ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
            <span>
              {totalTracked > 0
                ? `${completedTracked} of ${totalTracked} project requirements & deliverables completed`
                : item.is_completed
                  ? 'Project completed'
                  : 'Ready to build'}
            </span>
            <span className="font-semibold text-[var(--text-main)]">{pct}%</span>
          </div>
        </div>
      </div>

      {/* Project Body */}
      <div className="p-5 sm:p-6 space-y-6">
        {projectObjectives.length > 0 && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/50 p-4 space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Expected Outcomes
            </h3>
            <ul className="space-y-1.5 text-xs text-[var(--text-muted)]">
              {projectObjectives.map((obj, idx) => (
                <li key={idx} className="flex items-start gap-2 leading-relaxed">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Requirements & Deliverables Checklists */}
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-muted)]">
              Completing requirements tracks progress independently for this project.
            </p>
            <button
              type="button"
              onClick={() => setIsAdding((prev) => !prev)}
              className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer shrink-0"
            >
              {isAdding ? 'Cancel' : '+ Add Requirement / Deliverable'}
            </button>
          </div>

          {isAdding && (
            <form onSubmit={(e) => void handleCreateRequirement(e)} className="flex flex-col sm:flex-row gap-2">
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as ProjectRequirementType)}
                className="px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
              >
                <option value="requirement">Requirement</option>
                <option value="deliverable">Deliverable</option>
              </select>
              <input
                type="text"
                autoFocus
                required
                maxLength={1000}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="e.g. Provide OpenAPI documentation and integration tests"
                className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
              />
              <button
                type="submit"
                disabled={busyKey === 'create-req' || !newDesc.trim()}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
              >
                {busyKey === 'create-req' ? 'Adding...' : 'Add'}
              </button>
            </form>
          )}

          {renderChecklistSection(
            'Requirements',
            requirements,
            'No trackable requirements added yet.'
          )}

          {renderChecklistSection(
            'Deliverables',
            deliverables,
            staticDeliverables.length > 0
              ? `Reference deliverables: ${staticDeliverables.join(', ')}`
              : 'No trackable deliverables added yet.'
          )}
        </div>

        {/* Project Implementation Notes */}
        <TopicNotesPanel
          topicId={item.id}
          notes={item.notes || []}
          onChanged={onRefresh}
          onError={onError}
        />
      </div>
    </div>
  );
}
