'use client';

import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';
import { Button, IconButton } from './Button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  preventClose?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-xl',
};

export function Dialog({
  open,
  onClose,
  title,
  description,
  size = 'md',
  preventClose = false,
  footer,
  children,
}: DialogProps) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !preventClose) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, preventClose, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget && !preventClose) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
    >
      <div
        className={`w-full ${SIZE_CLASSES[size]} max-h-[85dvh] flex flex-col rounded-[var(--radius-lg)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-[var(--shadow-popover)] overflow-hidden`}
      >
        <div className="shrink-0 px-5 py-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-[16px] font-semibold text-[var(--text-main)] leading-snug"
            >
              {title}
            </h2>
            {description && (
              <p
                id={descId}
                className="text-[13px] text-[var(--text-muted)] mt-0.5 leading-snug"
              >
                {description}
              </p>
            )}
          </div>
          <IconButton
            label="Close dialog"
            disabled={preventClose}
            onClick={onClose}
            className="shrink-0 -mr-1 -mt-1"
          >
            <X className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
          </IconButton>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="shrink-0 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  isLoading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isLoading = false,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      preventClose={isLoading}
      footer={
        <>
          <Button variant="secondary" size="sm" disabled={isLoading} onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            size="sm"
            isLoading={isLoading}
            onClick={() => void onConfirm()}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-[14px] text-[var(--text-muted)] leading-relaxed">{description}</p>
    </Dialog>
  );
}
