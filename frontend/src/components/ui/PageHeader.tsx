'use client';

import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumb?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  breadcrumb,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <header
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--border-subtle)] ${className}`.trim()}
    >
      <div className="min-w-0 space-y-1">
        {breadcrumb && (
          <div className="text-[12px] text-[var(--text-muted)] mb-1">{breadcrumb}</div>
        )}
        <h1 className="text-[28px] sm:text-[30px] font-semibold tracking-[-0.025em] leading-[1.2] text-[var(--text-main)]">
          {title}
        </h1>
        {description && (
          <p className="text-[14px] text-[var(--text-muted)] leading-[1.45] max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </header>
  );
}
