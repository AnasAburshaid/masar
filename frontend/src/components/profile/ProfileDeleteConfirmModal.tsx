'use client';

import React from 'react';
import type { ProfileItem } from '@/types/profile';
import { formatCategoryLabel } from '@/lib/profileHubHelpers';
import { ConfirmDialog } from '@/components/ui';

interface ProfileDeleteConfirmModalProps {
  item: ProfileItem | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ProfileDeleteConfirmModal({
  item,
  isDeleting,
  onCancel,
  onConfirm,
}: ProfileDeleteConfirmModalProps) {
  return (
    <ConfirmDialog
      open={item !== null}
      onClose={onCancel}
      onConfirm={onConfirm}
      title={item?.is_confirmed === false ? 'Dismiss pending suggestion?' : 'Remove profile entry?'}
      description={
        item
          ? `Remove "${item.name}" (${formatCategoryLabel(item.category)}) from your Knowledge Profile? Future AI Mentor plans and recommendations will no longer reference it.`
          : ''
      }
      confirmLabel={item?.is_confirmed === false ? 'Dismiss' : 'Remove entry'}
      variant="danger"
      isLoading={isDeleting}
    />
  );
}
