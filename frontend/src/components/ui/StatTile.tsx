'use client';

import React from 'react';

export type StatTone = 'default' | 'brand' | 'success' | 'warning';

const VALUE_CLASSES: Record<StatTone, string> = {
  default: 'text-[var(--text-main)]',
  brand: 'text-[var(--brand-text)]',
  success: 'text-[var(--status-success-text)]',
  warning: 'text-[var(--status-warning-text)]',
};

interface StatTileProps {
  label: string;
  value: string | number;
  suffix?: string;
  tone?: StatTone;
  className?: string;
}

export function StatTile({
  label,
  value,
  suffix,
  tone = 'default',
  className = '',
}: StatTileProps) {
  return (
    <div className={`min-w-0 ${className}`.trim()}>
      <span className="text-[11px] font-medium text-[var(--text-muted)] block truncate">
        {label}
      </span>
      <span
        className={`mt-0.5 block text-xl font-semibold tabular-nums tracking-[-0.015em] ${VALUE_CLASSES[tone]}`}
      >
        {value}
        {suffix && (
          <span className="text-xs font-normal text-[var(--text-muted)] ml-0.5">
            {suffix}
          </span>
        )}
      </span>
    </div>
  );
}
