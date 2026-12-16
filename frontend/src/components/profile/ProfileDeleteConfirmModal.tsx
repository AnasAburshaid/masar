'use client';

import React from 'react';
import type { ProfileItem } from '@/types/profile';
import { formatCategoryLabel } from '@/lib/profileHubHelpers';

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
  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-profile-item-title"
        className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-5 space-y-2">
          <h3 id="delete-profile-item-title" className="text-base font-semibold text-[var(--text-main)]">
            Remove profile entry?
          </h3>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Remove <span className="font-semibold text-[var(--text-main)]">{item.name}</span> (
            {formatCategoryLabel(item.category)}) from your Knowledge Profile? Future AI Mentor plans and recommendations will no longer reference it.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="px-3.5 py-2 text-xs font-medium rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer"
          >
            {isDeleting ? 'Removing...' : 'Remove entry'}
          </button>
        </div>
      </div>
    </div>
  );
}
