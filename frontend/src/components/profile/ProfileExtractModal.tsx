'use client';

import React from 'react';
import type { DocumentItem } from '@/types/document';

interface ProfileExtractModalProps {
  isOpen: boolean;
  documents: DocumentItem[];
  selectedDocId: number | null;
  isLoadingDocs: boolean;
  isExtracting: boolean;
  onSelectDocId: (id: number) => void;
  onClose: () => void;
  onExtract: () => void;
}

export function ProfileExtractModal({
  isOpen,
  documents,
  selectedDocId,
  isLoadingDocs,
  isExtracting,
  onSelectDocId,
  onClose,
  onExtract,
}: ProfileExtractModalProps) {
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
            Select an uploaded CV, project doc, or syllabus. Masar will extract verified technical skills and structured projects (skipping duplicates and ignoring unfamiliar terms) for your approval.
          </p>

          {isLoadingDocs ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">
              Loading documents...
            </div>
          ) : documents.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)] space-y-1.5">
              <p>No documents uploaded yet.</p>
              <p>Upload a document in AI Mentor first.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Select Document
              </label>
              <select
                value={selectedDocId || ''}
                onChange={(e) => onSelectDocId(Number(e.target.value))}
                className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
              >
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.filename} ({doc.file_type})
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
              disabled={isExtracting || !selectedDocId}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 cursor-pointer"
            >
              {isExtracting ? 'Analyzing...' : 'Extract profile items'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
