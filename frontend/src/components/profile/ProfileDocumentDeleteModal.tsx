'use client';

import React from 'react';
import type { DocumentItem } from '@/types/document';

interface ProfileDocumentDeleteModalProps {
  document: DocumentItem | null;
  linkedConfirmedCount: number;
  linkedPendingCount: number;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ProfileDocumentDeleteModal({
  document,
  linkedConfirmedCount,
  linkedPendingCount,
  isDeleting,
  onCancel,
  onConfirm,
}: ProfileDocumentDeleteModalProps) {
  if (!document) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            Delete Document
          </h3>
        </div>

        <div className="px-5 py-4 space-y-2.5 text-xs text-[var(--text-muted)]">
          <p className="leading-relaxed">
            Are you sure you want to remove{' '}
            <span className="font-semibold text-[var(--text-main)]">
              &quot;{document.filename}&quot;
            </span>{' '}
            from your Document Library?
          </p>

          {(linkedConfirmedCount > 0 || linkedPendingCount > 0) && (
            <p className="p-3 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] leading-relaxed">
              This document is linked to {linkedConfirmedCount} confirmed and{' '}
              {linkedPendingCount} pending profile{' '}
              {linkedConfirmedCount + linkedPendingCount === 1 ? 'entry' : 'entries'}. Existing
              confirmed items will remain safely in your profile.
            </p>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="px-3.5 py-2 text-xs font-medium rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer"
          >
            {isDeleting ? 'Deleting...' : 'Delete document'}
          </button>
        </div>
      </div>
    </div>
  );
}
