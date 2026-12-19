'use client';

import React from 'react';

export function Table({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`w-full overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${className}`.trim()}
    >
      <table className="w-full border-collapse text-left text-[13px]">{children}</table>
    </div>
  );
}

export function TableHeader({ children }: { children: React.ReactNode }) {
  return (
    <thead className="bg-[var(--bg-subtle)]/70 border-b border-[var(--border-subtle)] text-[12px] font-medium text-[var(--text-muted)]">
      {children}
    </thead>
  );
}

export function TableBody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-[var(--border-subtle)]">{children}</tbody>;
}

export function TableRow({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <tr
      className={`hover:bg-[var(--bg-subtle)]/45 transition-colors duration-[120ms] ${className}`.trim()}
    >
      {children}
    </tr>
  );
}

export function TableHeadCell({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <th className={`px-4 py-2.5 font-medium whitespace-nowrap ${className}`.trim()}>{children}</th>;
}

export function TableCell({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <td className={`px-4 py-3 text-[var(--text-main)] ${className}`.trim()}>{children}</td>;
}

interface ListRowProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  leading?: React.ReactNode;
  title: React.ReactNode;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
}

export function ListRow({
  leading,
  title,
  meta,
  trailing,
  className = '',
  ...props
}: ListRowProps) {
  return (
    <div
      className={`flex items-center justify-between gap-3 px-4 py-3 bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]/50 transition-colors duration-[120ms] ${className}`.trim()}
      {...props}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-medium text-[var(--text-main)] truncate">
            {title}
          </div>
          {meta && (
            <div className="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
              {meta}
            </div>
          )}
        </div>
      </div>
      {trailing && <div className="shrink-0 flex items-center gap-2">{trailing}</div>}
    </div>
  );
}
