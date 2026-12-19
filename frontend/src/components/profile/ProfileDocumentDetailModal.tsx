'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { documentService } from '@/services/api/documents';
import { ApiError } from '@/services/api/errors';
import type { DocumentDetail, DocumentItem } from '@/types/document';
import type { ProfileItem } from '@/types/profile';
import { formatCategoryLabel, formatRelativeDateLabel } from '@/lib/profileHubHelpers';
import { Badge, Button, Dialog, InlineAlert } from '@/components/ui';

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
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={document.filename}
      description={`${String(document.file_type).toUpperCase()} · ${
        document.file_size_display ||
        `${Math.max(1, Math.round(document.file_size_bytes / 1024))} KB`
      } · Uploaded ${formatRelativeDateLabel(document.created_at)}`}
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            isLoading={isExtracting}
            onClick={() => void handleRunExtraction()}
          >
            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {document.extraction_status === 'failed'
                ? 'Retry extraction'
                : 'Extract profile items'}
            </span>
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-[13px]">
        {detailError && <InlineAlert variant="error" message={detailError} />}

        {document.extraction_status === 'failed' && document.extraction_error && (
          <InlineAlert
            variant="error"
            title="Last extraction failed"
            message={document.extraction_error}
          />
        )}

        {/* Linked Profile Items */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-[var(--text-main)]">
              Linked Profile Items ({linkedItems.length})
            </h3>
            <Badge
              variant={
                document.extraction_status === 'extracted'
                  ? 'success'
                  : document.extraction_status === 'failed'
                    ? 'danger'
                    : 'neutral'
              }
              dot
            >
              {document.extraction_status === 'extracted'
                ? 'Processed'
                : document.extraction_status === 'failed'
                  ? 'Failed'
                  : 'Uploaded'}
            </Badge>
          </div>

          {linkedItems.length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)]">
              No profile items are currently linked to this document.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {linkedItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onInspectProfileItem?.(item)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border text-[12px] cursor-pointer transition-colors ${
                    item.is_confirmed
                      ? 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-main)] hover:border-[var(--brand-border)]'
                      : 'bg-[var(--status-warning-bg)] border-[var(--status-warning-border)] text-[var(--status-warning-text)]'
                  }`}
                >
                  <span className="font-medium">{item.name}</span>
                  <span className="text-[11px] opacity-80">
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
            <h3 className="text-[13px] font-semibold text-[var(--text-main)]">
              AI Document Summary
            </h3>
            {!activeSummary && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isSummarizing}
                onClick={() => void handleSummarize()}
              >
                {isSummarizing ? 'Generating summary...' : 'Generate AI summary'}
              </Button>
            )}
          </div>

          {activeSummary ? (
            <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] leading-relaxed whitespace-pre-wrap text-[12px]">
              {activeSummary}
            </div>
          ) : (
            <p className="text-[12px] text-[var(--text-muted)]">
              Generate a summary to quickly review key skills and background detected in this file.
            </p>
          )}
        </section>

        {/* Extracted Text Content */}
        <section className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-[var(--text-main)]">
              Readable Document Content
            </h3>
            {detail?.char_count !== undefined && (
              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                {detail.char_count.toLocaleString()} chars
              </span>
            )}
          </div>

          {isLoadingDetail ? (
            <p className="text-[12px] text-[var(--text-muted)] py-3">
              Loading extracted document text...
            </p>
          ) : (
            <pre className="p-3.5 rounded-[var(--radius-md)] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)] whitespace-pre-wrap font-sans max-h-60 overflow-y-auto leading-relaxed">
              {detail?.extracted_text || 'No preview available.'}
            </pre>
          )}
        </section>
      </div>
    </Dialog>
  );
}
