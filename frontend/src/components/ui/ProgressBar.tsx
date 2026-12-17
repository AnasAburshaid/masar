'use client';

import React from 'react';

export type ProgressTone = 'brand' | 'success' | 'info' | 'warning' | 'danger' | 'neutral';

const TONE_CLASSES: Record<ProgressTone, string> = {
  brand: 'bg-[var(--brand-highlight)]',
  success: 'bg-[var(--status-success-dot)]',
  info: 'bg-[var(--status-info-dot)]',
  warning: 'bg-[var(--status-warning-dot)]',
  danger: 'bg-[var(--status-danger-dot)]',
  neutral: 'bg-[var(--text-subtle)]',
};

interface ProgressBarProps {
  value: number;
  tone?: ProgressTone;
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
}

export function ProgressBar({
  value,
  tone = 'brand',
  size = 'sm',
  label = 'Progress',
  className = '',
}: ProgressBarProps) {
  const bounded = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const heightClass = size === 'md' ? 'h-2' : 'h-1.5';

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(bounded)}
      className={`w-full ${heightClass} rounded-full bg-[var(--bg-subtle)] overflow-hidden ${className}`.trim()}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ease-[var(--ease-out-expo)] ${TONE_CLASSES[tone]}`}
        style={{ width: `${bounded}%` }}
      />
    </div>
  );
}
