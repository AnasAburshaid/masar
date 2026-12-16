'use client';

import React from 'react';
import type { DocumentItem } from '@/types/document';
import type { ProfileItem } from '@/types/profile';

interface ProfileSourceBadgeProps {
  item: ProfileItem;
  documentsById?: Record<number, DocumentItem>;
  onInspectDocument?: (doc: DocumentItem) => void;
}

export function ProfileSourceBadge({
  item,
  documentsById,
  onInspectDocument,
}: ProfileSourceBadgeProps) {
  if (item.source_type === 'document') {
    const sourceDoc = item.source_id ? documentsById?.[item.source_id] : undefined;
    if (sourceDoc && onInspectDocument) {
      return (
        <button
          type="button"
          onClick={() => onInspectDocument(sourceDoc)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
          title={`Inspect source document: ${sourceDoc.filename}`}
        >
          <span>Source: {sourceDoc.filename}</span>
        </button>
      );
    }
    return (
      <span className="text-[11px] text-[var(--text-muted)]">
        Source:{' '}
        {sourceDoc
          ? sourceDoc.filename
          : item.source_id
            ? `Uploaded document #${item.source_id}`
            : 'Uploaded document'}
      </span>
    );
  }

  if (item.source_type === 'conversation') {
    return (
      <span className="text-[11px] text-[var(--text-muted)]">
        Source: AI Mentor session
      </span>
    );
  }

  return (
    <span className="text-[11px] text-[var(--text-muted)]">
      Source: Manual entry
    </span>
  );
}
