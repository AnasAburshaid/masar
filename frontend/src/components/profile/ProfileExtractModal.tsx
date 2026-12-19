'use client';

import React, { useRef } from 'react';
import type { DocumentItem } from '@/types/document';

interface ProfileExtractModalProps {
  isOpen: boolean;
  documents: DocumentItem[];
  selectedDocId: number | null;
  isLoadingDocs: boolean;
  isUploadingDoc?: boolean;
  isExtracting: boolean;
  onSelectDocId: (id: number) => void;
  onUploadAndSelect?: (file: File) => Promise<void>;
  onClose: () => void;
  onExtract: () => void;
}

export function ProfileExtractModal({
  isOpen,
  documents,
  selectedDocId,
  isLoadingDocs,
  isUploadingDoc = false,
  isExtracting,
  onSelectDocId,
  onUploadAndSelect,
  onClose,
  onExtract,
}: ProfileExtractModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md max-h-[86dvh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            Extract from Document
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

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Choose a document from your Document Library or upload a new PDF, TXT, or Markdown file. Extracted skills, projects, experience, and education always enter your review queue before updating your profile.
          </p>

          {onUploadAndSelect && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-dashed border-[var(--border-strong)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--text-main)]">Upload new file</p>
                <p className="text-[11px] text-[var(--text-muted)]">PDF, TXT, or MD up to 10 MB</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.text,.md,.markdown"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void onUploadAndSelect(file);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingDoc || isExtracting}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isUploadingDoc ? 'Uploading...' : 'Choose file'}
              </button>
            </div>
          )}

          {isLoadingDocs ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">
              Loading documents...
            </div>
          ) : documents.length === 0 ? (
            <div className="py-4 text-center text-xs text-[var(--text-muted)]">
              No uploaded documents yet. Upload one above to begin extraction.
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Select Document
              </label>
              <select
                value={selectedDocId || ''}
                onChange={(e) => onSelectDocId(Number(e.target.value))}
                className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
              >
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.filename} ({doc.file_type})
                    {doc.extraction_status === 'failed'
                      ? ' - Retry failed'
                      : doc.extraction_status === 'extracted'
                        ? ' - Processed'
                        : ''}
                  </option>
                ))}
              </select>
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
          {documents.length > 0 && !isLoadingDocs && (
            <button
              type="button"
              onClick={onExtract}
              disabled={isExtracting || isUploadingDoc || !selectedDocId}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] disabled:opacity-50 cursor-pointer"
            >
              {isExtracting ? 'Analyzing...' : 'Extract profile items'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
