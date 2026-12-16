'use client';

import React, { useEffect, useState } from 'react';
import { documentService } from '@/services/api/documents';
import { ApiError } from '@/services/api/errors';
import type { DocumentDetail, DocumentItem } from '@/types/document';
import type { ProfileItem } from '@/types/profile';
import { formatCategoryLabel, formatRelativeDateLabel } from '@/lib/profileHubHelpers';

interface ProfileDocumentDetailModalProps {
  document: DocumentItem | null;
  linkedItems: ProfileItem[];
  onClose: () => void;
  onExtractDocument: (doc: DocumentItem) => Promise<void>;
  onDocumentUpdated?: (doc: DocumentItem) => void;
  onInspectProfileItem?: (item: ProfileItem) => void;
}

export function ProfileDocumentDetailModal({
  document,
  linkedItems,
  onClose,
  onExtractDocument,
  onDocumentUpdated,
  onInspectProfileItem,
}: ProfileDocumentDetailModalProps) {
  if (!document) return null;

  return (
    <ProfileDocumentDetailModalContent
      key={document.id}
      document={document}
      linkedItems={linkedItems}
      onClose={onClose}
      onExtractDocument={onExtractDocument}
      onDocumentUpdated={onDocumentUpdated}
      onInspectProfileItem={onInspectProfileItem}
    />
  );
}

function ProfileDocumentDetailModalContent({
  document,
  linkedItems,
  onClose,
  onExtractDocument,
  onDocumentUpdated,
  onInspectProfileItem,
}: {
  document: DocumentItem;
  linkedItems: ProfileItem[];
  onClose: () => void;
  onExtractDocument: (doc: DocumentItem) => Promise<void>;
  onDocumentUpdated?: (doc: DocumentItem) => void;
  onInspectProfileItem?: (item: ProfileItem) => void;
}) {
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(true);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);

  useEffect(() => {
    let active = true;

    documentService.getDocument(document.id).then(
      (res) => {
        if (active) {
          setDetail(res);
          setIsLoadingDetail(false);
        }
      },
      (err: unknown) => {
        if (active) {
          setDetailError(
            err instanceof ApiError ? err.detail || err.message : 'Failed to load document contents.'
          );
          setIsLoadingDetail(false);
        }
      }
    );

    return () => {
      active = false;
    };
  }, [document.id]);

  const activeSummary = detail?.summary ?? document.summary;

  const handleSummarize = async () => {
    setIsSummarizing(true);
    setDetailError(null);
    try {
      const res = await documentService.summarizeDocument(document.id);
      setDetail((prev) => (prev ? { ...prev, summary: res.summary } : prev));
      onDocumentUpdated?.({ ...document, summary: res.summary });
    } catch (err) {
      setDetailError(
        err instanceof ApiError ? err.detail || err.message : 'Failed to summarize document.'
      );
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleRunExtraction = async () => {
    setIsExtracting(true);
    setDetailError(null);
    try {
      await onExtractDocument(document);
    } catch (err) {
      setDetailError(
        err instanceof ApiError ? err.detail || err.message : 'Failed to extract profile data.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase">
                {document.file_type}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                {document.file_size_display || `${Math.max(1, Math.round(document.file_size_bytes / 1024))} KB`}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Uploaded {formatRelativeDateLabel(document.created_at)}
              </span>
            </div>
            <h3 className="text-base font-semibold text-[var(--text-main)] break-words">
              {document.filename}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close document inspector"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] transition-colors cursor-pointer shrink-0"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 text-xs">
          {detailError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300">
              {detailError}
            </div>
          )}

          {document.extraction_status === 'failed' && document.extraction_error && (
            <div className="p-3.5 rounded-xl bg-rose-500/8 border border-rose-500/25 text-rose-700 dark:text-rose-300 space-y-1">
              <p className="font-semibold">Last profile extraction failed</p>
              <p>{document.extraction_error}</p>
            </div>
          )}

          {/* Linked Profile Items */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-semibold text-[var(--text-main)]">
                Extracted Profile Items ({linkedItems.length})
              </h4>
              <button
                type="button"
                onClick={() => void handleRunExtraction()}
                disabled={isExtracting}
                className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline disabled:opacity-50 cursor-pointer"
              >
                {isExtracting
                  ? 'Analyzing document...'
                  : document.extraction_status === 'failed'
                    ? 'Retry extraction'
                    : 'Run profile extraction'}
              </button>
            </div>

            {linkedItems.length === 0 ? (
              <p className="text-[var(--text-muted)]">
                No profile items are currently linked to this document.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {linkedItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onInspectProfileItem?.(item)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors ${
                      item.is_confirmed
                        ? 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-main)] hover:border-teal-500/50'
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200 hover:border-amber-500'
                    }`}
                  >
                    <span className="font-medium">{item.name}</span>
                    <span className="text-[10px] opacity-75">
                      {formatCategoryLabel(item.category)}
                      {!item.is_confirmed ? ' · Pending' : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* AI Summary */}
          <section className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-semibold text-[var(--text-main)]">AI Document Summary</h4>
              {!activeSummary && (
                <button
                  type="button"
                  onClick={() => void handleSummarize()}
                  disabled={isSummarizing}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline disabled:opacity-50 cursor-pointer"
                >
                  {isSummarizing ? 'Generating summary...' : 'Generate AI summary'}
                </button>
              )}
            </div>

            {activeSummary ? (
              <div className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] leading-relaxed whitespace-pre-wrap">
                {activeSummary}
              </div>
            ) : (
              <p className="text-[var(--text-muted)]">
                Generate an executive summary to quickly review key skills and background detected in this file.
              </p>
            )}
          </section>

          {/* Extracted Text Content */}
          <section className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-semibold text-[var(--text-main)]">Readable Document Content</h4>
              {detail?.char_count !== undefined && (
                <span className="text-[11px] text-[var(--text-muted)]">
                  {detail.char_count.toLocaleString()} characters
                </span>
              )}
            </div>

            {isLoadingDetail ? (
              <p className="text-[var(--text-muted)] py-4">Loading extracted document text...</p>
            ) : (
              <pre className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] whitespace-pre-wrap font-sans max-h-64 overflow-y-auto leading-relaxed">
                {detail?.extracted_text || 'No preview available.'}
              </pre>
            )}
          </section>
        </div>

        <div className="shrink-0 px-5 sm:px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-xl border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
