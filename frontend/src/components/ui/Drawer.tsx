'use client';

import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  side?: 'left' | 'right';
  widthClass?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  side = 'right',
  widthClass = 'w-full max-w-[400px]',
  headerActions,
  children,
}: DrawerProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sideAlign = side === 'left' ? 'justify-start' : 'justify-end';
  const borderClass = side === 'left' ? 'border-r' : 'border-l';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-[60] flex ${sideAlign} bg-black/45 backdrop-blur-[2px] transition-opacity duration-[150ms]`}
    >
      <div
        className={`${widthClass} h-full flex flex-col bg-[var(--bg-surface)] ${borderClass} border-[var(--border-subtle)] shadow-[var(--shadow-popover)]`}
      >
        <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-[15px] font-semibold text-[var(--text-main)] truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-[12px] text-[var(--text-muted)] truncate">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {headerActions}
            <IconButton label={`Close ${title}`} onClick={onClose}>
              <X className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </IconButton>
          </div>
        </div>
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
      </div>
    </div>
  );
}
