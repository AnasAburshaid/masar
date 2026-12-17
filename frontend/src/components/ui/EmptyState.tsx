'use client';

import React from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  actions,
  className = '',
}: EmptyStateProps) {
  return (
    <section
      className={`rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-3 ${className}`.trim()}
    >
      {icon && (
        <div className="mx-auto w-10 h-10 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center">
          {icon}
        </div>
      )}
      <h2 className="text-base sm:text-lg font-semibold text-[var(--text-main)]">
        {title}
      </h2>
      <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {actions && (
        <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
          {actions}
        </div>
      )}
    </section>
  );
}
