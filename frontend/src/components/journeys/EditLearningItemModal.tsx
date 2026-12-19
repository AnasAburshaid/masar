'use client';

import React, { useState } from 'react';
import { topicService } from '@/services/api/topics';
import { ApiError } from '@/services/api/errors';
import { parseCommaList, parseLinesToList } from '@/lib/journeyEditHelpers';
import { LearningItemType, ProjectDetails, Topic } from '@/types/journey';

interface EditLearningItemModalProps {
  sectionId: number;
  defaultOrder: number;
  item?: Topic | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function EditLearningItemModal({
  sectionId,
  defaultOrder,
  item,
  onClose,
  onSaved,
}: EditLearningItemModalProps) {
  const [title, setTitle] = useState(item?.title ?? '');
  const [itemType, setItemType] = useState<LearningItemType>(
    item?.item_type ?? 'module'
  );
  const [description, setDescription] = useState(item?.description ?? '');
  const [projectDesc, setProjectDesc] = useState(
    item?.project_details?.description ?? ''
  );
  const [projectObjectives, setProjectObjectives] = useState(
    (item?.project_details?.objectives ?? []).join('\n')
  );
  const [projectDeliverables, setProjectDeliverables] = useState(
    (item?.project_details?.deliverables ?? []).join('\n')
  );
  const [projectTechs, setProjectTechs] = useState(
    (item?.project_details?.technologies ?? []).join(', ')
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchingAwayFromProject =
    item?.item_type === 'project' && itemType !== 'project';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setError('Item title cannot be empty.');
      return;
    }

    if (
      switchingAwayFromProject &&
      !confirm(
        `Change "${item?.title}" from a Practical Project to ${itemType}? Project-specific details (technologies/deliverables summary) will be cleared.`
      )
    ) {
      return;
    }

    const projectDetails: ProjectDetails | null =
      itemType === 'project'
        ? {
            description: projectDesc.trim() || description.trim(),
            objectives: parseLinesToList(projectObjectives),
            deliverables: parseLinesToList(projectDeliverables),
            technologies: parseCommaList(projectTechs),
          }
        : null;

    setIsSaving(true);
    setError(null);
    try {
      if (item) {
        await topicService.updateTopic(item.id, {
          title: cleanedTitle,
          item_type: itemType,
          description: description.trim(),
          project_details: projectDetails,
        });
      } else {
        await topicService.createTopic({
          section_id: sectionId,
          title: cleanedTitle,
          item_type: itemType,
          order: defaultOrder,
          description: description.trim(),
          project_details: projectDetails,
        });
      }
      await onSaved();
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.userMessage : 'Failed to save learning item.'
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
            {item ? 'Edit Learning Item' : 'Add Learning Item'}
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
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Item Type
              </label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value as LearningItemType)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
              >
                <option value="module">Learning Module</option>
                <option value="project">Practical Project</option>
                <option value="topic">Topic</option>
              </select>
              {switchingAwayFromProject && (
                <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                  Switching away from Practical Project will clear project metadata on save.
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[var(--text-main)]">
                  Title *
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
                placeholder="e.g. Coroutines, Tasks, and Event Loops"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Explanation / Summary
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what this module covers or what this project builds..."
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
              />
            </div>

            {itemType === 'project' && (
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Practical Project Scope &amp; Technologies
                </p>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Project Scope Description
                  </label>
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={projectDesc}
                    onChange={(e) => setProjectDesc(e.target.value)}
                    placeholder="Detailed build scenario and architectural constraints..."
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Expected Outcomes (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={projectObjectives}
                    onChange={(e) => setProjectObjectives(e.target.value)}
                    placeholder="Handle idempotent webhooks&#10;Write integration tests"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Reference Deliverables (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={projectDeliverables}
                    onChange={(e) => setProjectDeliverables(e.target.value)}
                    placeholder="Dockerfile + Compose stack&#10;README architecture diagram"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Technologies &amp; Tools (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={projectTechs}
                    onChange={(e) => setProjectTechs(e.target.value)}
                    placeholder="Python, FastAPI, PostgreSQL, Docker"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
                  />
                </div>
              </div>
            )}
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
              {isSaving ? 'Saving...' : item ? 'Save Item' : 'Add Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
