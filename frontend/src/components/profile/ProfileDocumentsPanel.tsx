'use client';

import React, { useRef, useState } from 'react';
import type { DocumentItem } from '@/types/document';
import type { ProfileItem } from '@/types/profile';
import { formatRelativeDateLabel } from '@/lib/profileHubHelpers';

interface ProfileDocumentsPanelProps {
  documents: DocumentItem[];
  isLoadingDocs: boolean;
  isUploading: boolean;
  extractingDocId: number | null;
  confirmedItems: ProfileItem[];
  inferredItems: ProfileItem[];
  onUploadFile: (file: File, autoExtract: boolean) => Promise<void>;
  onExtractDocument: (doc: DocumentItem) => Promise<void>;
  onInspectDocument: (doc: DocumentItem) => void;
  onRequestDeleteDocument: (doc: DocumentItem) => void;
  onJumpToReview?: (docId: number) => void;
}

const ACCEPTED_EXTENSIONS = '.pdf,.txt,.text,.md,.markdown';

function formatFileTypeLabel(fileType: DocumentItem['file_type']): string {
  switch (fileType) {
    case 'pdf':
      return 'PDF';
    case 'markdown':
      return 'Markdown';
    case 'text':
      return 'Text';
    default:
      return String(fileType).toUpperCase();
  }
}

function getStatusDisplay(doc: DocumentItem): {
  label: string;
  badgeClass: string;
  actionLabel: string;
} {
  const status = doc.extraction_status || 'uploaded';
  if (status === 'failed') {
    return {
      label: 'Extraction failed',
      badgeClass:
        'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25',
      actionLabel: 'Retry extraction',
    };
  }
  if (status === 'extracted') {
    return {
      label: 'Processed',
      badgeClass:
        'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25',
      actionLabel: 'Re-extract',
    };
  }
  return {
    label: 'Not extracted yet',
    badgeClass:
      'bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)]',
    actionLabel: 'Extract profile info',
  };
}

export function ProfileDocumentsPanel({
  documents,
  isLoadingDocs,
  isUploading,
  extractingDocId,
  confirmedItems,
  inferredItems,
  onUploadFile,
  onExtractDocument,
  onInspectDocument,
  onRequestDeleteDocument,
  onJumpToReview,
}: ProfileDocumentsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [autoExtractOnUpload, setAutoExtractOnUpload] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];
    await onUploadFile(file, autoExtractOnUpload);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
      <div className="px-6 py-5 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-main)]">
            Document Library ({documents.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Upload resumes, project specs, or learning materials in PDF, Markdown, or Text format to extract reviewable profile details.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="self-start sm:self-auto px-3.5 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
        >
          {isUploading ? 'Uploading...' : 'Upload document'}
        </button>
      </div>

      {/* Upload Dropzone */}
      <div className="p-5 sm:p-6 border-b border-[var(--border-subtle)] bg-[var(--bg-page)] space-y-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
            isDragging
              ? 'border-teal-500 bg-teal-500/5'
              : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-surface)]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            onChange={(e) => void handleFiles(e.target.files)}
            className="hidden"
            aria-label="Upload document file"
          />

          <div className="space-y-2">
            <div className="mx-auto w-9 h-9 rounded-lg bg-[var(--bg-subtle)] text-teal-700 dark:text-teal-300 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
            </div>
            <p className="text-xs font-medium text-[var(--text-main)]">
              Drop a PDF, TXT, or Markdown file here, or{' '}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="text-teal-700 dark:text-teal-300 hover:underline font-semibold cursor-pointer"
              >
                browse your device
              </button>
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Maximum size 10 MB. Extracted items remain awaiting your review before entering your confirmed profile.
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoExtractOnUpload}
            onChange={(e) => setAutoExtractOnUpload(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-teal-600"
          />
          <span>Automatically extract profile details into the review queue after upload</span>
        </label>
      </div>

      {/* Document List */}
      {isLoadingDocs ? (
        <div className="p-10 text-center text-xs text-[var(--text-muted)]">
          Loading document library...
        </div>
      ) : documents.length === 0 ? (
        <div className="p-10 text-center space-y-2">
          <p className="text-sm font-medium text-[var(--text-main)]">
            No documents uploaded yet
          </p>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
            Upload your resume, portfolio notes, or course syllabus above to let Masar extract structured skills, projects, experience, and education for your review.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)]">
          {documents.map((doc) => {
            const statusInfo = getStatusDisplay(doc);
            const isBusy = extractingDocId === doc.id;
            const pendingCount = inferredItems.filter(
              (i) => i.source_type === 'document' && i.source_id === doc.id
            ).length;
            const confirmedCount = confirmedItems.filter(
              (i) => i.source_type === 'document' && i.source_id === doc.id
            ).length;

            return (
              <div
                key={doc.id}
                className="p-5 hover:bg-[var(--bg-subtle)]/35 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectDocument(doc)}
                      className="text-sm font-semibold text-[var(--text-main)] hover:text-teal-700 dark:hover:text-teal-300 text-left break-words cursor-pointer"
                    >
                      {doc.filename}
                    </button>

                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                      {formatFileTypeLabel(doc.file_type)}
                    </span>

                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${statusInfo.badgeClass}`}>
                      {statusInfo.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                    <span>{doc.file_size_display || `${Math.max(1, Math.round(doc.file_size_bytes / 1024))} KB`}</span>
                    <span aria-hidden="true">/</span>
                    <span>Uploaded {formatRelativeDateLabel(doc.created_at)}</span>
                    {confirmedCount > 0 && (
                      <>
                        <span aria-hidden="true">/</span>
                        <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                          {confirmedCount} confirmed in profile
                        </span>
                      </>
                    )}
                    {pendingCount > 0 && (
                      <>
                        <span aria-hidden="true">/</span>
                        <button
                          type="button"
                          onClick={() => onJumpToReview?.(doc.id)}
                          className="text-amber-700 dark:text-amber-300 font-medium hover:underline cursor-pointer"
                        >
                          {pendingCount} pending review
                        </button>
                      </>
                    )}
                  </div>

                  {doc.extraction_status === 'failed' && doc.extraction_error && (
                    <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/8 border border-rose-500/20 rounded-lg px-2.5 py-1.5 mt-1">
                      {doc.extraction_error}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onInspectDocument(doc)}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                  >
                    Inspect
                  </button>

                  <button
                    type="button"
                    onClick={() => void onExtractDocument(doc)}
                    disabled={isBusy}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600/12 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300 hover:bg-teal-600/20 dark:hover:bg-teal-500/25 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {isBusy ? 'Processing...' : statusInfo.actionLabel}
                  </button>

                  <button
                    type="button"
                    onClick={() => onRequestDeleteDocument(doc)}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
