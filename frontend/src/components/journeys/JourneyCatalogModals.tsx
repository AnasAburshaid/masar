'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { documentService } from '@/services/api/documents';
import { journeyService } from '@/services/api/journeys';
import { ApiError } from '@/services/api/errors';
import type { Journey } from '@/types/journey';

interface JourneyFormModalProps {
  isOpen: boolean;
  editingJourney: Journey | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function JourneyFormModal({
  editingJourney,
  onClose,
  onSaved,
}: Omit<JourneyFormModalProps, 'isOpen'>) {
  const [title, setTitle] = useState(editingJourney?.title ?? '');
  const [description, setDescription] = useState(editingJourney?.description ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isSubmitting, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Journey title is required.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      if (editingJourney) {
        await journeyService.updateJourney(editingJourney.id, {
          title: title.trim(),
          description: description.trim(),
        });
      } else {
        await journeyService.createJourney({
          title: title.trim(),
          description: description.trim(),
        });
      }
      onClose();
      await onSaved();
    } catch (err: unknown) {
      setFormError(
        err instanceof ApiError
          ? err.userMessage
          : editingJourney
            ? 'Failed to update journey.'
            : 'Failed to create journey.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="journey-form-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-popover)] overflow-hidden">
        <div className="shrink-0 px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div>
            <h2
              id="journey-form-modal-title"
              className="text-base font-semibold text-[var(--text-main)]"
            >
              {editingJourney ? 'Edit Learning Journey' : 'Create Learning Journey'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {editingJourney
                ? 'Update the title or focus description.'
                : 'Set a clear target title and optional description.'}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close modal"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
            {formError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[var(--status-danger-bg)] border border-[var(--border-subtle)] text-xs text-[var(--status-danger-text)]"
              >
                {formError}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="journey-title-input" className="text-xs font-medium text-[var(--text-main)]">
                  Journey Title *
                </label>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {title.length}/100
                </span>
              </div>
              <input
                id="journey-title-input"
                type="text"
                required
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Distributed Systems in Go"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25 focus:border-[var(--brand-accent)]"
              />
            </div>

            <div>
              <label htmlFor="journey-desc-input" className="block text-xs font-medium text-[var(--text-main)] mb-1">
                Description (Optional)
              </label>
              <textarea
                id="journey-desc-input"
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key goals, architecture patterns, and learning objectives..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25 focus:border-[var(--brand-accent)] resize-none"
              />
            </div>
          </div>

          <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              disabled={!title.trim()}
            >
              {isSubmitting
                ? 'Saving...'
                : editingJourney
                  ? 'Save Changes'
                  : 'Create Roadmap'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface JourneyDeleteModalProps {
  journey: Journey | null;
  onClose: () => void;
  onDeleted: () => Promise<void>;
  onError: (msg: string) => void;
}

export function JourneyDeleteModal({
  journey,
  onClose,
  onDeleted,
  onError,
}: JourneyDeleteModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!journey) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [journey, isDeleting, onClose]);

  if (!journey) return null;

  const handleConfirm = async () => {
    setIsDeleting(true);
    try {
      await journeyService.deleteJourney(journey.id);
      onClose();
      await onDeleted();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to delete journey.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="journey-delete-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) onClose();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 shadow-[var(--shadow-popover)] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--status-danger-bg)] text-[var(--status-danger-text)] flex items-center justify-center shrink-0">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>
          <Button variant="ghost" size="icon" disabled={isDeleting} onClick={onClose} aria-label="Close modal">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </Button>
        </div>

        <div>
          <h2 id="journey-delete-modal-title" className="text-base font-semibold text-[var(--text-main)]">
            Delete Journey?
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed break-words">
            Are you sure you want to delete{' '}
            <strong className="text-[var(--text-main)]">&ldquo;{journey.title}&rdquo;</strong>?
            This permanently removes all its sections, topics, and study notes.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" disabled={isDeleting} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" isLoading={isDeleting} onClick={handleConfirm}>
            {isDeleting ? 'Deleting...' : 'Delete Permanently'}
          </Button>
        </div>
      </div>
    </div>
  );
}

interface JourneyImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerated: (journeyId: number) => void;
}

export function JourneyImportModal({
  onClose,
  onGenerated,
}: Omit<JourneyImportModalProps, 'isOpen'>) {
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importInstructions, setImportInstructions] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isImporting, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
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
      onClose();
      onGenerated(created.id);
    } catch (err: unknown) {
      setImportError(
        err instanceof ApiError
          ? err.userMessage
          : 'Failed to import and generate journey from document.'
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="journey-import-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isImporting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <h2 id="journey-import-modal-title" className="text-base font-semibold text-[var(--text-main)]">
            Import Roadmap Document
          </h2>
          <Button
            variant="ghost"
            size="icon"
            disabled={isImporting}
            onClick={onClose}
            aria-label="Close modal"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {importError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[var(--status-danger-bg)] border border-[var(--border-subtle)] text-xs text-[var(--status-danger-text)]"
            >
              {importError}
            </div>
          )}

          <div>
            <label htmlFor="journey-import-file" className="block text-xs font-medium text-[var(--text-main)] mb-1.5">
              Roadmap File (.pdf, .md, .txt) *
            </label>
            <input
              id="journey-import-file"
              type="file"
              accept=".pdf,.md,.markdown,.txt"
              onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
              className="w-full text-xs text-[var(--text-muted)] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[var(--brand-accent)] file:text-[var(--brand-on-accent)] hover:file:bg-[var(--brand-hover)] cursor-pointer"
            />
          </div>

          <div>
            <label htmlFor="journey-import-guidance" className="block text-xs font-medium text-[var(--text-main)] mb-1">
              Optional Guidance
            </label>
            <textarea
              id="journey-import-guidance"
              rows={2}
              maxLength={500}
              value={importInstructions}
              onChange={(e) => setImportInstructions(e.target.value)}
              placeholder="e.g. Keep weekly pacing and emphasize practical capstone deliverables"
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25 focus:border-[var(--brand-accent)] resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" disabled={isImporting} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isImporting}
              disabled={!importFile}
            >
              {isImporting ? 'Generating Journey...' : 'Generate Journey'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
