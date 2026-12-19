'use client';

import React from 'react';

export type BadgeVariant =
  | 'neutral'
  | 'brand'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-[var(--bg-subtle)] text-[var(--text-on-subtle)] border-[var(--border-subtle)]',
  brand: 'bg-[var(--brand-soft)] text-[var(--brand-text)] border-[var(--brand-border)]',
  success: 'bg-[var(--status-success-bg)] text-[var(--status-success-text)] border-[var(--status-success-border)]',
  warning: 'bg-[var(--status-warning-bg)] text-[var(--status-warning-text)] border-[var(--status-warning-border)]',
  danger: 'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)] border-[var(--status-danger-border)]',
  info: 'bg-[var(--status-info-bg)] text-[var(--status-info-text)] border-[var(--status-info-border)]',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-[var(--text-subtle)]',
  brand: 'bg-[var(--brand-accent)]',
  success: 'bg-[var(--status-success-dot)]',
  warning: 'bg-[var(--status-warning-dot)]',
  danger: 'bg-[var(--status-danger-dot)]',
  info: 'bg-[var(--status-info-dot)]',
};

interface BadgeProps {
  variant?: BadgeVariant;
  dot?: boolean;
  icon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function Badge({
  variant = 'neutral',
  dot = false,
  icon,
  className = '',
  children,
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[var(--radius-sm)] border text-[12px] font-medium leading-tight shrink-0 ${BADGE_CLASSES[variant]} ${className}`.trim()}
    >
      {icon ? (
        <span aria-hidden="true" className="inline-flex items-center shrink-0">
          {icon}
        </span>
      ) : dot ? (
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[variant]}`}
        />
      ) : null}
      <span>{children}</span>
    </span>
  );
}
