'use client';

import React, { useRef } from 'react';
import { Upload } from 'lucide-react';
import type { DocumentItem } from '@/types/document';
import { Button, Dialog } from '@/components/ui';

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

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      size="md"
      preventClose={isExtracting || isUploadingDoc}
      title="Extract from Document"
      description="Extracted skills, experience, projects, and education always enter your review queue before updating your confirmed profile."
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled={isExtracting || isUploadingDoc}
            onClick={onClose}
          >
            Cancel
          </Button>
          {documents.length > 0 && !isLoadingDocs && (
            <Button
              variant="primary"
              size="sm"
              isLoading={isExtracting}
              disabled={isUploadingDoc || !selectedDocId}
              onClick={onExtract}
            >
              Extract profile items
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4 text-[13px]">
        {onUploadAndSelect && (
          <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--bg-page)] border border-dashed border-[var(--border-strong)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-[var(--text-main)]">Upload new file</p>
              <p className="text-[12px] text-[var(--text-muted)]">PDF, TXT, or MD up to 10 MB</p>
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
            <Button
              variant="secondary"
              size="sm"
              disabled={isUploadingDoc || isExtracting}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{isUploadingDoc ? 'Uploading...' : 'Choose file'}</span>
            </Button>
          </div>
        )}

        {isLoadingDocs ? (
          <div className="py-6 text-center text-[13px] text-[var(--text-muted)]">
            Loading documents...
          </div>
        ) : documents.length === 0 ? (
          <div className="py-4 text-center text-[13px] text-[var(--text-muted)]">
            No uploaded documents yet. Upload one above to begin extraction.
          </div>
        ) : (
          <div className="space-y-1.5">
            <label
              htmlFor="extract-doc-select"
              className="block text-[13px] font-medium text-[var(--text-main)]"
            >
              Select Document
            </label>
            <select
              id="extract-doc-select"
              value={selectedDocId || ''}
              onChange={(e) => onSelectDocId(Number(e.target.value))}
              className="w-full text-[13px] px-3 py-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25 focus:border-[var(--brand-accent)]"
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
    </Dialog>
  );
}
