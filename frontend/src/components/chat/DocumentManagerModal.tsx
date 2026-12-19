'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  FileText,
  Map as MapIcon,
  MoreHorizontal,
  Paperclip,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { DocumentDetail, DocumentItem } from '@/types/document';
import { documentService } from '@/services/api/documents';
import { profileService } from '@/services/api/profile';
import { ApiError } from '@/services/api/errors';
import {
  Badge,
  type BadgeVariant,
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  IconButton,
  InlineAlert,
} from '@/components/ui';

interface DocumentManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeDocumentId: number | null;
  onSelectDocument: (doc: DocumentItem | null) => void;
  onAttachAndPlan?: (doc: DocumentItem) => void;
}

function getFileTypeBadge(type: string): { label: string; variant: BadgeVariant } {
  switch (type) {
    case 'pdf':
      return { label: 'PDF', variant: 'danger' };
    case 'markdown':
      return { label: 'MD', variant: 'brand' };
    default:
      return { label: 'TXT', variant: 'neutral' };
  }
}

function getExtractionStatusBadge(doc: DocumentItem): {
  label: string;
  variant: BadgeVariant;
} {
  if (doc.extraction_status === 'failed') {
    return { label: 'Failed', variant: 'danger' };
  }
  if (doc.extraction_status === 'extracted') {
    return { label: 'Processed', variant: 'success' };
  }
  if (doc.summary) {
    return { label: 'Summarized', variant: 'info' };
  }
  return { label: 'Ready', variant: 'neutral' };
}

export function DocumentManagerModal({
  isOpen,
  onClose,
  activeDocumentId,
  onSelectDocument,
  onAttachAndPlan,
}: DocumentManagerModalProps) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [summarizingId, setSummarizingId] = useState<number | null>(null);
  const [extractingProfileId, setExtractingProfileId] = useState<number | null>(null);
  const [extractSuccessMsg, setExtractSuccessMsg] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<DocumentDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<DocumentItem | null>(null);
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;

    void (async () => {
      try {
        setIsLoading(true);
        const docs = await documentService.listDocuments();
        if (isMounted) {
          setDocuments(docs);
        }
      } catch (err) {
        if (isMounted) {
          setErrorMsg(
            err instanceof ApiError
              ? err.detail || err.message
              : err instanceof Error
                ? err.message
                : 'Failed to load documents.'
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  const handleFileUpload = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    const isValidExt =
      lowerName.endsWith('.pdf') || lowerName.endsWith('.txt') || lowerName.endsWith('.md');
    if (!isValidExt) {
      setErrorMsg(
        'Unsupported file format. Please upload PDF (.pdf), Text (.txt), or Markdown (.md).'
      );
      return;
    }

    if (file.size === 0) {
      setErrorMsg('Cannot upload an empty file.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('File exceeds 10 MB maximum upload limit.');
      return;
    }

    try {
      setIsUploading(true);
      setErrorMsg(null);
      const uploaded = await documentService.uploadDocument(file);
      setDocuments((prev) => [uploaded, ...prev]);
      onSelectDocument(uploaded);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.detail || err.message
          : err instanceof Error
            ? err.message
            : 'Failed to upload document.'
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      void handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const executeDelete = async () => {
    if (!pendingDeleteDoc) return;
    setIsDeletingDoc(true);
    try {
      setErrorMsg(null);
      await documentService.deleteDocument(pendingDeleteDoc.id);
      setDocuments((prev) => prev.filter((d) => d.id !== pendingDeleteDoc.id));
      if (activeDocumentId === pendingDeleteDoc.id) {
        onSelectDocument(null);
      }
      if (selectedDetail?.id === pendingDeleteDoc.id) {
        setSelectedDetail(null);
      }
      setPendingDeleteDoc(null);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.detail || err.message : 'Failed to delete document.'
      );
    } finally {
      setIsDeletingDoc(false);
    }
  };

  const handleSummarize = async (doc: DocumentItem) => {
    try {
      setSummarizingId(doc.id);
      setErrorMsg(null);
      const result = await documentService.summarizeDocument(doc.id);
      setDocuments((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, summary: result.summary } : d))
      );
      if (selectedDetail && selectedDetail.id === doc.id) {
        setSelectedDetail({ ...selectedDetail, summary: result.summary });
      }
    } catch {
      setErrorMsg('Failed to generate AI summary.');
    } finally {
      setSummarizingId(null);
    }
  };

  const handleViewDetail = async (doc: DocumentItem) => {
    try {
      setIsLoadingDetail(true);
      setErrorMsg(null);
      const detail = await documentService.getDocument(doc.id);
      setSelectedDetail(detail);
    } catch {
      setErrorMsg('Failed to load document content.');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleExtractToProfile = async (doc: DocumentItem) => {
    try {
      setExtractingProfileId(doc.id);
      setErrorMsg(null);
      setExtractSuccessMsg(null);
      const res = await profileService.extractFromDocument(doc.id);
      setExtractSuccessMsg(
        `Extracted ${res.extracted_items.length} suggested records from '${doc.filename}' into your Knowledge Profile review queue.`
      );
    } catch {
      setErrorMsg('Failed to extract profile skills from document.');
    } finally {
      setExtractingProfileId(null);
    }
  };

  const attachedDoc = documents.find((d) => d.id === activeDocumentId) ?? null;

  return (
    <>
      <Drawer
        open={isOpen}
        onClose={onClose}
        side="right"
        widthClass="w-full max-w-[460px]"
        title="Conversation Documents"
        subtitle="Attach resumes, syllabi, or specs as verified context"
      >
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
            {errorMsg && (
              <InlineAlert
                variant="error"
                message={errorMsg}
                onDismiss={() => setErrorMsg(null)}
              />
            )}

            {extractSuccessMsg && (
              <InlineAlert
                variant="success"
                message={extractSuccessMsg}
                onDismiss={() => setExtractSuccessMsg(null)}
              />
            )}

            {/* Active Attached Context Spotlight */}
            {attachedDoc && (
              <Card variant="subtle" padding="sm" className="border-[var(--brand-border)] bg-[var(--brand-soft)]/60">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--brand-text)]">
                      <Paperclip className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Attached to current conversation</span>
                    </div>
                    <p className="text-[13px] font-semibold text-[var(--text-main)] truncate">
                      {attachedDoc.filename}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onSelectDocument(null)}
                  >
                    Detach
                  </Button>
                </div>
              </Card>
            )}

            {/* Compact Upload Dropzone */}
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              className={`border border-dashed rounded-[var(--radius-md)] p-4 text-center transition-colors ${
                dragActive
                  ? 'border-[var(--brand-accent)] bg-[var(--brand-soft)]'
                  : 'border-[var(--border-strong)] hover:border-[var(--brand-border)] bg-[var(--bg-page)]/50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    void handleFileUpload(e.target.files[0]);
                  }
                }}
                className="hidden"
              />
              <div className="flex flex-col items-center justify-center gap-1.5">
                <div className="w-8 h-8 rounded-[var(--radius-md)] bg-[var(--brand-soft)] border border-[var(--brand-border)] text-[var(--brand-text)] flex items-center justify-center">
                  <Upload className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <p className="text-[13px] font-medium text-[var(--text-main)]">
                  Drop a file here, or{' '}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="text-[var(--brand-text)] hover:underline font-semibold cursor-pointer"
                  >
                    browse device
                  </button>
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  PDF, Markdown (.md), or Text (.txt) up to 10 MB
                </p>
                {isUploading && (
                  <p className="text-[12px] text-[var(--brand-text)] font-medium mt-1">
                    Uploading &amp; processing document...
                  </p>
                )}
              </div>
            </div>

            {/* Inline Document Preview */}
            {selectedDetail && (
              <Card variant="subtle" padding="sm" className="space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                  <div className="min-w-0 flex items-center gap-2">
                    <Badge variant={getFileTypeBadge(selectedDetail.file_type).variant}>
                      {getFileTypeBadge(selectedDetail.file_type).label}
                    </Badge>
                    <span className="text-[13px] font-semibold text-[var(--text-main)] truncate">
                      {selectedDetail.filename}
                    </span>
                  </div>
                  <IconButton
                    label="Close preview"
                    onClick={() => setSelectedDetail(null)}
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </IconButton>
                </div>

                {selectedDetail.summary && (
                  <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--brand-soft)]/70 border border-[var(--brand-border)] text-[12px] space-y-1">
                    <p className="font-semibold text-[var(--brand-text)]">AI Summary</p>
                    <p className="text-[var(--text-main)] whitespace-pre-wrap leading-relaxed">
                      {selectedDetail.summary}
                    </p>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Extracted Text Preview</span>
                    <span className="font-mono">
                      {(selectedDetail.char_count || selectedDetail.extracted_text.length).toLocaleString()} chars
                    </span>
                  </div>
                  <pre className="max-h-40 overflow-y-auto p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-muted)] whitespace-pre-wrap leading-relaxed">
                    {selectedDetail.extracted_text}
                  </pre>
                </div>
              </Card>
            )}

            {/* Document Library List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                  Your Documents ({documents.length})
                </h3>
              </div>

              {isLoading ? (
                <div className="py-8 text-center text-[13px] text-[var(--text-muted)]">
                  Loading documents...
                </div>
              ) : documents.length === 0 ? (
                <EmptyState
                  icon={<FileText className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                  title="No documents uploaded"
                  description="Upload a resume, syllabus, or project spec to attach it to this conversation."
                />
              ) : (
                <div className="space-y-2">
                  {documents.map((doc) => {
                    const isActive = activeDocumentId === doc.id;
                    const typeBadge = getFileTypeBadge(doc.file_type);
                    const statusBadge = getExtractionStatusBadge(doc);
                    const isSummarizing = summarizingId === doc.id;
                    const isExtractingProf = extractingProfileId === doc.id;

                    return (
                      <Card
                        key={doc.id}
                        variant="default"
                        padding="sm"
                        className={`space-y-2.5 transition-colors ${
                          isActive ? 'border-[var(--brand-border)] bg-[var(--brand-soft)]/35' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant={typeBadge.variant}>{typeBadge.label}</Badge>
                              <Badge variant={statusBadge.variant} dot>
                                {statusBadge.label}
                              </Badge>
                              {isActive && <Badge variant="brand">Attached</Badge>}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleViewDetail(doc)}
                              className="block text-[13px] font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left break-words cursor-pointer"
                            >
                              {doc.filename}
                            </button>
                            <p className="text-[11px] font-mono text-[var(--text-muted)]">
                              {doc.file_size_display || `${(doc.file_size_bytes / 1024).toFixed(1)} KB`} ·{' '}
                              {new Date(doc.created_at).toLocaleDateString()}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant={isActive ? 'secondary' : 'primary'}
                              size="sm"
                              onClick={() => {
                                if (isActive) {
                                  onSelectDocument(null);
                                } else {
                                  onSelectDocument(doc);
                                  onClose();
                                }
                              }}
                            >
                              {isActive ? 'Detach' : 'Attach'}
                            </Button>

                            <DropdownMenu
                              align="right"
                              label={`Document actions for ${doc.filename}`}
                              trigger={
                                <IconButton label={`More actions for ${doc.filename}`}>
                                  <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                                </IconButton>
                              }
                            >
                              {onAttachAndPlan && (
                                <DropdownMenuItem
                                  icon={<MapIcon className="w-3.5 h-3.5" />}
                                  onClick={() => {
                                    onSelectDocument(doc);
                                    onAttachAndPlan(doc);
                                    onClose();
                                  }}
                                >
                                  Plan roadmap from document
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                disabled={isLoadingDetail}
                                icon={<Eye className="w-3.5 h-3.5" />}
                                onClick={() => void handleViewDetail(doc)}
                              >
                                Preview contents
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={isSummarizing}
                                icon={<Sparkles className="w-3.5 h-3.5" />}
                                onClick={() => void handleSummarize(doc)}
                              >
                                {isSummarizing
                                  ? 'Summarizing...'
                                  : doc.summary
                                    ? 'Regenerate AI summary'
                                    : 'Summarize document'}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={isExtractingProf}
                                icon={<UserPlus className="w-3.5 h-3.5" />}
                                onClick={() => void handleExtractToProfile(doc)}
                              >
                                {isExtractingProf
                                  ? 'Extracting...'
                                  : 'Extract to Knowledge Profile'}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                danger
                                icon={<Trash2 className="w-3.5 h-3.5" />}
                                onClick={() => setPendingDeleteDoc(doc)}
                              >
                                Delete document
                              </DropdownMenuItem>
                            </DropdownMenu>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 flex items-center justify-between gap-2">
            <span className="text-[12px] text-[var(--text-muted)]">
              {activeDocumentId ? '1 document attached' : 'No document attached'}
            </span>
            <Button variant="secondary" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </Drawer>

      <ConfirmDialog
        open={pendingDeleteDoc !== null}
        onClose={() => setPendingDeleteDoc(null)}
        onConfirm={executeDelete}
        title="Delete document"
        description={
          pendingDeleteDoc
            ? `Remove "${pendingDeleteDoc.filename}" from your documents? Confirmed profile records previously approved from it remain intact.`
            : ''
        }
        confirmLabel="Delete"
        variant="danger"
        isLoading={isDeletingDoc}
      />
    </>
  );
}
