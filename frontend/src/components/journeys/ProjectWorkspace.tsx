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
import { requirementService } from '@/services/api/requirements';
import { topicService } from '@/services/api/topics';
import { ApiError } from '@/services/api/errors';
import { computeReorderUpdates, getDestructiveConfirmMessage } from '@/lib/journeyEditHelpers';
import { splitProjectRequirements } from '@/lib/phaseWorkspaceHelpers';
import { FullTopicItem, ProjectRequirement, ProjectRequirementType } from '@/types/journey';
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
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<ProjectRequirementType>('requirement');
  const [editingReqId, setEditingReqId] = useState<number | null>(null);
  const [editingReqDesc, setEditingReqDesc] = useState('');
  const [editingReqType, setEditingReqType] = useState<ProjectRequirementType>('requirement');
  const [pendingDeleteReq, setPendingDeleteReq] = useState<ProjectRequirement | null>(null);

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

  const performDeleteRequirement = async (req: ProjectRequirement) => {
    setBusyKey(`del-req-${req.id}`);
    try {
      await requirementService.delete(req.id);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to delete requirement.');
    } finally {
      setBusyKey(null);
      setPendingDeleteReq(null);
    }
  };

  const handleDeleteRequirement = (req: ProjectRequirement) => {
    if (req.is_completed) {
      setPendingDeleteReq(req);
      return;
    }
    void performDeleteRequirement(req);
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
      <h3 className="text-[14px] font-semibold text-[var(--text-main)]">
        {heading} ({entries.filter((e) => e.is_completed).length}/{entries.length})
      </h3>
      {entries.length === 0 ? (
        <p className="text-[13px] text-[var(--text-muted)]">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {entries.map((req, idx) => (
            <li
              key={req.id}
              className={`rounded-[var(--radius-md)] border px-3.5 py-2.5 transition-colors ${
                req.is_completed
                  ? 'bg-[var(--status-success-bg)]/50 border-[var(--status-success-border)]'
                  : 'bg-[var(--bg-page)]/50 border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              {editingReqId === req.id ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={editingReqType}
                    onChange={(e) => setEditingReqType(e.target.value as ProjectRequirementType)}
                    className="px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-main)]"
                  >
                    <option value="requirement">Requirement</option>
                    <option value="deliverable">Deliverable</option>
                  </select>
                  <input
                    type="text"
                    maxLength={1000}
                    value={editingReqDesc}
                    onChange={(e) => setEditingReqDesc(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditingReqId(null);
                        setEditingReqDesc('');
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busyKey === `edit-req-${req.id}` || !editingReqDesc.trim()}
                      onClick={() => void handleSaveRequirementEdit(req.id)}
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
                      checked={req.is_completed}
                      disabled={busyKey === `req-${req.id}`}
                      onChange={() => void handleToggleRequirement(req.id)}
                      className="mt-0.5 w-4 h-4 rounded accent-[var(--brand-accent)] bg-[var(--bg-surface)] border-[var(--border-strong)] cursor-pointer shrink-0"
                    />
                    <span
                      className={`text-[13px] sm:text-[14px] leading-relaxed break-words ${
                        req.is_completed
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-main)]'
                      }`}
                    >
                      {req.description}
                    </span>
                  </label>

                  <DropdownMenu
                    align="right"
                    label={`Item actions for ${req.description}`}
                    trigger={
                      <IconButton label="Item actions">
                        <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </IconButton>
                    }
                  >
                    <DropdownMenuItem
                      disabled={idx === 0 || busyKey === 'reorder-req'}
                      icon={<ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} />}
                      onClick={() => void handleMoveRequirement(entries, idx, 'up')}
                    >
                      Move up
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={idx === entries.length - 1 || busyKey === 'reorder-req'}
                      icon={<ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />}
                      onClick={() => void handleMoveRequirement(entries, idx, 'down')}
                    >
                      Move down
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
                      onClick={() => {
                        setEditingReqId(req.id);
                        setEditingReqDesc(req.description);
                        setEditingReqType(req.requirement_type);
                      }}
                    >
                      Edit item
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      danger
                      disabled={busyKey === `del-req-${req.id}`}
                      icon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
                      onClick={() => handleDeleteRequirement(req)}
                    >
                      Remove item
                    </DropdownMenuItem>
                  </DropdownMenu>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <Card variant="default" padding="lg" className="space-y-6">
      {/* Project Header */}
      <div className="space-y-4 pb-5 border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="warning">Project</Badge>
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
              disabled={busyKey === 'project-toggle'}
              onClick={() => void handleToggleProjectDirect()}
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
                    Edit project details
                  </DropdownMenuItem>
                )}
                {item.is_completed && (
                  <DropdownMenuItem
                    icon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />}
                    onClick={() =>
                      router.push(`/revision?targetType=topic&targetId=${item.id}`)
                    }
                  >
                    Revise project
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

          {projectDescription && (
            <p className="text-[14px] text-[var(--text-muted)] leading-[1.6] whitespace-pre-wrap max-w-3xl">
              {projectDescription}
            </p>
          )}
        </div>

        {technologies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-medium text-[var(--text-muted)] mr-1">
              Stack &amp; tools:
            </span>
            {technologies.map((tech) => (
              <Badge key={tech} variant="neutral">
                {tech}
              </Badge>
            ))}
          </div>
        )}

        <div className="pt-1 space-y-1.5">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)] tabular-nums">
            <span>
              {totalTracked > 0
                ? `${completedTracked} of ${totalTracked} project requirements & deliverables completed`
                : item.is_completed
                  ? 'Project marked complete'
                  : 'Ready to build'}
            </span>
            <span className="font-mono font-medium text-[var(--text-main)]">{pct}%</span>
          </div>
          <ProgressBar
            value={pct}
            tone={item.is_completed ? 'success' : 'warning'}
            size="sm"
            label={`${item.title} progress`}
          />
        </div>
      </div>

      {/* Project Body */}
      <div className="space-y-6">
        {projectObjectives.length > 0 && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 p-4 space-y-2">
            <h3 className="text-[14px] font-semibold text-[var(--text-main)]">
              Expected Outcomes
            </h3>
            <ul className="space-y-1.5 text-[13px] text-[var(--text-muted)]">
              {projectObjectives.map((obj, idx) => (
                <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                  <span
                    aria-hidden="true"
                    className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--status-warning-dot)] shrink-0"
                  />
                  <span className="text-[var(--text-main)]">{obj}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Requirements & Deliverables Checklists */}
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] text-[var(--text-muted)]">
              Completing requirements tracks checklist progress for this project.
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsAdding((prev) => !prev)}
            >
              {!isAdding && <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />}
              <span>{isAdding ? 'Cancel' : 'Add Requirement / Deliverable'}</span>
            </Button>
          </div>

          {isAdding && (
            <form onSubmit={(e) => void handleCreateRequirement(e)} className="flex flex-col sm:flex-row gap-2">
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as ProjectRequirementType)}
                className="px-3 py-2 rounded-[var(--radius-md)] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-main)]"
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
                className="flex-1 px-3 py-2 rounded-[var(--radius-md)] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={busyKey === 'create-req' || !newDesc.trim()}
                className="shrink-0"
              >
                {busyKey === 'create-req' ? 'Adding...' : 'Add'}
              </Button>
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

      <ConfirmDialog
        open={pendingDeleteReq !== null}
        onClose={() => setPendingDeleteReq(null)}
        onConfirm={() =>
          pendingDeleteReq ? performDeleteRequirement(pendingDeleteReq) : Promise.resolve()
        }
        title="Remove completed item"
        description={
          pendingDeleteReq
            ? getDestructiveConfirmMessage(
                pendingDeleteReq.requirement_type === 'deliverable'
                  ? 'completed deliverable'
                  : 'completed requirement',
                pendingDeleteReq.description,
                1,
                'completed checkpoint'
              )
            : ''
        }
        confirmLabel="Remove"
        variant="danger"
        isLoading={pendingDeleteReq !== null && busyKey === `del-req-${pendingDeleteReq.id}`}
      />
    </Card>
  );
}
