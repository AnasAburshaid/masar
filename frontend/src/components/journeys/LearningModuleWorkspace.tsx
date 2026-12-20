'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardCheck,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { objectiveService } from '@/services/api/objectives';
import { topicService } from '@/services/api/topics';
import { ApiError } from '@/services/api/errors';
import { computeReorderUpdates, getDestructiveConfirmMessage } from '@/lib/journeyEditHelpers';
import { sortObjectives } from '@/lib/phaseWorkspaceHelpers';
import { FullTopicItem, LearningObjective } from '@/types/journey';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  IconButton,
  LinkButton,
  ProgressBar,
} from '@/components/ui';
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
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isAddingObjective, setIsAddingObjective] = useState(false);
  const [newObjectiveText, setNewObjectiveText] = useState('');
  const [editingObjectiveId, setEditingObjectiveId] = useState<number | null>(null);
  const [editingObjectiveText, setEditingObjectiveText] = useState('');
  const [pendingDeleteObj, setPendingDeleteObj] = useState<LearningObjective | null>(null);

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

  const performDeleteObjective = async (obj: LearningObjective) => {
    setBusyKey(`del-obj-${obj.id}`);
    try {
      await objectiveService.delete(obj.id);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to remove objective.');
    } finally {
      setBusyKey(null);
      setPendingDeleteObj(null);
    }
  };

  const handleDeleteObjective = (obj: LearningObjective) => {
    if (obj.is_completed) {
      setPendingDeleteObj(obj);
      return;
    }
    void performDeleteObjective(obj);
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
      await Promise.all(
        updates.map((u) => objectiveService.update(u.id, { order: u.order }))
      );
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
    <Card variant="default" padding="lg" className="space-y-6">
      {/* Header */}
      <div className="space-y-4 pb-5 border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">
              {item.item_type === 'module' ? 'Module' : 'Topic'}
            </Badge>
            <Badge variant={item.is_completed ? 'success' : 'brand'} dot>
              {item.is_completed ? 'Completed' : 'In progress'}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LinkButton
              href={`/topics/${item.id}/assessment?journeyId=${journeyId}`}
              variant="secondary"
              size="sm"
            >
              <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Assess</span>
            </LinkButton>

            <Button
              variant={item.is_completed ? 'secondary' : 'primary'}
              size="sm"
              disabled={busyKey === 'topic-toggle'}
              onClick={() => void handleToggleTopicDirect()}
            >
              {item.is_completed ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Reopen</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" strokeWidth={2.2} aria-hidden="true" />
                  <span>Mark Complete</span>
                </>
              )}
            </Button>

            {(onEditItem || item.is_completed) && (
              <DropdownMenu
                align="right"
                label={`Actions for ${item.title}`}
                trigger={
                  <IconButton label={`More options for ${item.title}`}>
                    <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </IconButton>
                }
              >
                {onEditItem && (
                  <DropdownMenuItem
                    icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
                    onClick={onEditItem}
                  >
                    Edit module details
                  </DropdownMenuItem>
                )}
                {item.is_completed && (
                  <DropdownMenuItem
                    icon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />}
                    onClick={() =>
                      router.push(`/revision?targetType=topic&targetId=${item.id}`)
                    }
                  >
                    Revise topic
                  </DropdownMenuItem>
                )}
              </DropdownMenu>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[var(--text-main)] leading-snug break-words">
            {item.title}
          </h2>

          {item.description && (
            <p className="text-[14px] text-[var(--text-muted)] leading-[1.6] whitespace-pre-wrap max-w-3xl">
              {item.description}
            </p>
          )}
        </div>

        {/* Item Progress */}
        <div className="pt-1 space-y-1.5">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)] tabular-nums">
            <span>
              {item.progress.uses_child_items
                ? `${completedCount} of ${totalCount} learning objectives completed`
                : item.is_completed
                  ? 'Module marked complete'
                  : 'Not completed yet'}
            </span>
            <span className="font-mono font-medium text-[var(--text-main)]">{pct}%</span>
          </div>
          <ProgressBar
            value={pct}
            tone={item.is_completed ? 'success' : 'brand'}
            size="sm"
            label={`${item.title} completion`}
          />
        </div>
      </div>

      {/* Interactive Learning Objectives Checklist */}
      <section aria-label="Learning objectives checklist" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--text-main)]">
              Learning Objectives ({objectives.filter((o) => o.is_completed).length}/{objectives.length})
            </h3>
            <p className="text-[12px] text-[var(--text-muted)]">
              Check off each concept independently as you master it.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsAddingObjective((prev) => !prev)}
          >
            {!isAddingObjective && <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />}
            <span>{isAddingObjective ? 'Cancel' : 'Add Objective'}</span>
          </Button>
        </div>

        {objectives.length === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] p-4 text-[13px] text-[var(--text-muted)]">
            No individual objectives added yet. Add checkpoints above or mark this module complete when ready.
          </div>
        ) : (
          <ul className="space-y-2">
            {objectives.map((obj, idx) => (
              <li
                key={obj.id}
                className={`rounded-[var(--radius-md)] border px-3.5 py-2.5 transition-colors ${
                  obj.is_completed
                    ? 'bg-[var(--status-success-bg)]/50 border-[var(--status-success-border)]'
                    : 'bg-[var(--bg-page)]/50 border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                {editingObjectiveId === obj.id ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={1000}
                      value={editingObjectiveText}
                      onChange={(e) => setEditingObjectiveText(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingObjectiveId(null);
                          setEditingObjectiveText('');
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busyKey === `edit-obj-${obj.id}` || !editingObjectiveText.trim()}
                        onClick={() => void handleSaveObjectiveEdit(obj.id)}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer py-0.5">
                      <input
                        type="checkbox"
                        checked={obj.is_completed}
                        disabled={busyKey === `obj-${obj.id}`}
                        onChange={() => void handleToggleObjective(obj.id)}
                        className="mt-0.5 w-4 h-4 rounded accent-[var(--brand-accent)] bg-[var(--bg-surface)] border-[var(--border-strong)] cursor-pointer shrink-0"
                      />
                      <span
                        className={`text-[13px] sm:text-[14px] leading-relaxed break-words ${
                          obj.is_completed
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-main)]'
                        }`}
                      >
                        {obj.description}
                      </span>
                    </label>

                    <DropdownMenu
                      align="right"
                      label={`Objective actions for ${obj.description}`}
                      trigger={
                        <IconButton label="Objective actions">
                          <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </IconButton>
                      }
                    >
                      <DropdownMenuItem
                        disabled={idx === 0 || busyKey === 'reorder-obj'}
                        icon={<ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        onClick={() => void handleMoveObjective(idx, 'up')}
                      >
                        Move up
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={idx === objectives.length - 1 || busyKey === 'reorder-obj'}
                        icon={<ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        onClick={() => void handleMoveObjective(idx, 'down')}
                      >
                        Move down
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        onClick={() => {
                          setEditingObjectiveId(obj.id);
                          setEditingObjectiveText(obj.description);
                        }}
                      >
                        Edit objective
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        danger
                        disabled={busyKey === `del-obj-${obj.id}`}
                        icon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        onClick={() => handleDeleteObjective(obj)}
                      >
                        Remove objective
                      </DropdownMenuItem>
                    </DropdownMenu>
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
              className="flex-1 px-3 py-2 rounded-[var(--radius-md)] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={busyKey === 'create-obj' || !newObjectiveText.trim()}
              className="shrink-0"
            >
              {busyKey === 'create-obj' ? 'Adding...' : 'Add Objective'}
            </Button>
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

      <ConfirmDialog
        open={pendingDeleteObj !== null}
        onClose={() => setPendingDeleteObj(null)}
        onConfirm={() =>
          pendingDeleteObj ? performDeleteObjective(pendingDeleteObj) : Promise.resolve()
        }
        title="Remove completed objective"
        description={
          pendingDeleteObj
            ? getDestructiveConfirmMessage(
                'completed objective',
                pendingDeleteObj.description,
                1,
                'completed checkpoint'
              )
            : ''
        }
        confirmLabel="Remove"
        variant="danger"
        isLoading={pendingDeleteObj !== null && busyKey === `del-obj-${pendingDeleteObj.id}`}
      />
    </Card>
  );
}
