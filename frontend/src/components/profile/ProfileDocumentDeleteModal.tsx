'use client';

import React from 'react';
import type { DocumentItem } from '@/types/document';
import { ConfirmDialog } from '@/components/ui';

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
  const totalLinked = linkedConfirmedCount + linkedPendingCount;
  const linkedNote =
    totalLinked > 0
      ? ` This document is linked to ${linkedConfirmedCount} confirmed and ${linkedPendingCount} pending profile ${
          totalLinked === 1 ? 'entry' : 'entries'
        }. Existing confirmed items will remain in your profile.`
      : '';

  return (
    <ConfirmDialog
      open={document !== null}
      onClose={onCancel}
      onConfirm={onConfirm}
      title="Delete Document"
      description={
        document
          ? `Are you sure you want to remove "${document.filename}" from your Document Library?${linkedNote}`
          : ''
      }
      confirmLabel="Delete document"
      variant="danger"
      isLoading={isDeleting}
    />
  );
}
