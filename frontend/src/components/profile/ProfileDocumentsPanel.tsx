'use client';

import React, { useRef, useState } from 'react';
import {
  Eye,
  FileText,
  MoreHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DocumentItem } from '@/types/document';
import type { ProfileItem } from '@/types/profile';
import { formatRelativeDateLabel } from '@/lib/profileHubHelpers';
import {
  Badge,
  type BadgeVariant,
  Button,
  Card,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHeadCell,
  TableHeader,
  TableRow,
} from '@/components/ui';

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
  badgeVariant: BadgeVariant;
  actionLabel: string;
} {
  const status = doc.extraction_status || 'uploaded';
  if (status === 'failed') {
    return {
      label: 'Failed',
      badgeVariant: 'danger',
      actionLabel: 'Retry extraction',
    };
  }
  if (status === 'extracted') {
    return {
      label: 'Processed',
      badgeVariant: 'success',
      actionLabel: 'Re-extract',
    };
  }
  return {
    label: 'Uploaded',
    badgeVariant: 'neutral',
    actionLabel: 'Extract records',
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
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-main)]">
            Document Library ({documents.length})
          </h2>
          <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
            Upload resumes, syllabi, or project notes (PDF, Markdown, Text) to extract reviewable profile records.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="self-start sm:self-auto shrink-0"
        >
          <Upload className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{isUploading ? 'Uploading...' : 'Upload document'}</span>
        </Button>
      </div>

      {/* Upload Dropzone Card */}
      <Card variant="default" padding="md" className="space-y-3">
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
          className={`rounded-[var(--radius-md)] border border-dashed p-5 text-center transition-colors ${
            isDragging
              ? 'border-[var(--brand-accent)] bg-[var(--brand-soft)]'
              : 'border-[var(--border-strong)] hover:border-[var(--brand-border)] bg-[var(--bg-page)]/50'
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

          <div className="space-y-1.5">
            <div className="mx-auto w-9 h-9 rounded-[var(--radius-md)] bg-[var(--brand-soft)] border border-[var(--brand-border)] text-[var(--brand-text)] flex items-center justify-center">
              <Upload className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-[13px] font-medium text-[var(--text-main)]">
              Drop a PDF, TXT, or Markdown file here, or{' '}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="text-[var(--brand-text)] hover:underline font-semibold cursor-pointer"
              >
                browse files
              </button>
            </p>
            <p className="text-[12px] text-[var(--text-muted)]">
              Up to 10 MB. Extracted items remain awaiting review before entering your confirmed profile.
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-[12px] text-[var(--text-muted)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoExtractOnUpload}
            onChange={(e) => setAutoExtractOnUpload(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-[var(--brand-accent)]"
          />
          <span>Automatically extract profile suggestions into the review queue after upload</span>
        </label>
      </Card>

      {/* Document Table / Mobile Cards */}
      {isLoadingDocs ? (
        <Card variant="default" padding="lg" className="text-center text-[13px] text-[var(--text-muted)]">
          Loading document library...
        </Card>
      ) : documents.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No documents uploaded yet"
          description="Upload your resume, portfolio notes, or syllabus above to extract structured skills, projects, experience, and education for your review."
          actions={
            <Button
              variant="secondary"
              size="sm"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              Upload document
            </Button>
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <tr>
                  <TableHeadCell>Document</TableHeadCell>
                  <TableHeadCell>Type</TableHeadCell>
                  <TableHeadCell>Uploaded</TableHeadCell>
                  <TableHeadCell>Status</TableHeadCell>
                  <TableHeadCell>Extracted Records</TableHeadCell>
                  <TableHeadCell className="text-right">Actions</TableHeadCell>
                </tr>
              </TableHeader>
              <TableBody>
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
                    <TableRow key={doc.id}>
                      <TableCell className="max-w-[280px]">
                        <button
                          type="button"
                          onClick={() => onInspectDocument(doc)}
                          className="font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left break-words cursor-pointer"
                        >
                          {doc.filename}
                        </button>
                        <p className="text-[11px] text-[var(--text-muted)] font-mono mt-0.5">
                          {doc.file_size_display ||
                            `${Math.max(1, Math.round(doc.file_size_bytes / 1024))} KB`}
                        </p>
                        {doc.extraction_status === 'failed' && doc.extraction_error && (
                          <p className="text-[12px] text-[var(--status-danger-text)] mt-1">
                            {doc.extraction_error}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">{formatFileTypeLabel(doc.file_type)}</Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-[12px] text-[var(--text-muted)] font-mono">
                        {formatRelativeDateLabel(doc.created_at)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant={statusInfo.badgeVariant} dot>
                          {isBusy ? 'Processing...' : statusInfo.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-[12px]">
                        {confirmedCount === 0 && pendingCount === 0 ? (
                          <span className="text-[var(--text-subtle)]">—</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            {confirmedCount > 0 && (
                              <span className="text-[var(--status-success-text)] font-medium">
                                {confirmedCount} confirmed
                              </span>
                            )}
                            {pendingCount > 0 && (
                              <button
                                type="button"
                                onClick={() => onJumpToReview?.(doc.id)}
                                className="text-[var(--status-warning-text)] font-medium hover:underline cursor-pointer"
                              >
                                {pendingCount} pending review
                              </button>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void onExtractDocument(doc)}
                          >
                            {isBusy ? 'Processing...' : statusInfo.actionLabel}
                          </Button>
                          <DropdownMenu
                            align="right"
                            label={`Document actions for ${doc.filename}`}
                            trigger={
                              <IconButton label={`Actions for ${doc.filename}`}>
                                <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                              </IconButton>
                            }
                          >
                            <DropdownMenuItem
                              icon={<Eye className="w-3.5 h-3.5" strokeWidth={1.75} />}
                              onClick={() => onInspectDocument(doc)}
                            >
                              Inspect document
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={isBusy}
                              icon={<Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />}
                              onClick={() => void onExtractDocument(doc)}
                            >
                              {statusInfo.actionLabel}
                            </DropdownMenuItem>
                            {pendingCount > 0 && onJumpToReview && (
                              <DropdownMenuItem
                                onClick={() => onJumpToReview(doc.id)}
                              >
                                Review pending ({pendingCount})
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              danger
                              icon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
                              onClick={() => onRequestDeleteDocument(doc)}
                            >
                              Delete document
                            </DropdownMenuItem>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Responsive List */}
          <Card variant="default" padding="none" className="md:hidden divide-y divide-[var(--border-subtle)] overflow-hidden">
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
                <div key={doc.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <button
                        type="button"
                        onClick={() => onInspectDocument(doc)}
                        className="text-[14px] font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left break-words cursor-pointer"
                      >
                        {doc.filename}
                      </button>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <Badge variant="neutral">{formatFileTypeLabel(doc.file_type)}</Badge>
                        <Badge variant={statusInfo.badgeVariant} dot>
                          {isBusy ? 'Processing...' : statusInfo.label}
                        </Badge>
                        <span>Uploaded {formatRelativeDateLabel(doc.created_at)}</span>
                      </div>
                    </div>

                    <DropdownMenu
                      align="right"
                      label={`Document actions for ${doc.filename}`}
                      trigger={
                        <IconButton label={`Actions for ${doc.filename}`}>
                          <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                        </IconButton>
                      }
                    >
                      <DropdownMenuItem
                        icon={<Eye className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        onClick={() => onInspectDocument(doc)}
                      >
                        Inspect document
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={isBusy}
                        icon={<Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        onClick={() => void onExtractDocument(doc)}
                      >
                        {statusInfo.actionLabel}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        danger
                        icon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        onClick={() => onRequestDeleteDocument(doc)}
                      >
                        Delete document
                      </DropdownMenuItem>
                    </DropdownMenu>
                  </div>

                  {(confirmedCount > 0 || pendingCount > 0) && (
                    <div className="flex flex-wrap items-center gap-3 text-[12px]">
                      {confirmedCount > 0 && (
                        <span className="text-[var(--status-success-text)] font-medium">
                          {confirmedCount} confirmed
                        </span>
                      )}
                      {pendingCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onJumpToReview?.(doc.id)}
                          className="text-[var(--status-warning-text)] font-medium hover:underline cursor-pointer"
                        >
                          {pendingCount} pending review
                        </button>
                      )}
                    </div>
                  )}

                  {doc.extraction_status === 'failed' && doc.extraction_error && (
                    <p className="text-[12px] text-[var(--status-danger-text)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-[var(--radius-sm)] px-2.5 py-1.5">
                      {doc.extraction_error}
                    </p>
                  )}
                </div>
              );
            })}
          </Card>
        </>
      )}
    </div>
  );
}
