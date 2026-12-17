'use client';

import React from 'react';
import Link from 'next/link';
import { Badge, Card, LinkButton } from '@/components/ui';
import type { UpNextActionItem } from '@/lib/dashboardHelpers';

interface UpNextQueueCardProps {
  items: UpNextActionItem[];
  className?: string;
}

function PriorityIcon({ label }: { label: UpNextActionItem['priorityLabel'] }) {
  if (label === 'Up next') {
    return (
      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
      </svg>
    );
  }
  if (label === 'High priority') {
    return (
      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.5h16.7a1 1 0 00.86-1.64l-7.5-13a1 1 0 00-1.72 0z" />
      </svg>
    );
  }
  return (
    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  );
}

export function UpNextQueueCard({ items, className = '' }: UpNextQueueCardProps) {
  return (
    <Card className={`flex flex-col justify-between gap-4 min-w-0 ${className}`.trim()} padding="md">
      <div className="space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              Up Next &amp; Recommendations
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Prioritized actions for your current study session
            </p>
          </div>
          <LinkButton href="/assessments" variant="tertiary" size="sm">
            Assessments
          </LinkButton>
        </div>

        {items.length > 0 ? (
          <ul className="divide-y divide-[var(--border-subtle)] -mx-2">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="group min-h-[44px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 px-2.5 py-3 rounded-xl hover:bg-[var(--bg-subtle)]/70 transition-[background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={item.badgeVariant}
                        icon={<PriorityIcon label={item.priorityLabel} />}
                      >
                        {item.priorityLabel}
                      </Badge>
                      <span className="text-xs sm:text-[13px] font-semibold text-[var(--text-main)] break-words">
                        {item.title}
                      </span>
                    </div>
                    {item.subtitle && (
                      <p className="text-xs text-[var(--text-muted)] line-clamp-2 sm:line-clamp-1">
                        {item.subtitle}
                      </p>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-text)] shrink-0">
                    <span>{item.ctaLabel}</span>
                    <svg
                      className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M9 5l7 7-7 7" />
                    </svg>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-xl bg-[var(--bg-subtle)]/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Take an assessment on any topic to unlock targeted recommendations and gap insights.
            </p>
            <LinkButton href="/assessments" variant="secondary" size="sm" className="shrink-0 w-full sm:w-auto">
              Take quiz
            </LinkButton>
          </div>
        )}
      </div>
    </Card>
  );
}
