'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronRight,
  ClipboardCheck,
  Compass,
  RotateCcw,
} from 'lucide-react';
import { Badge, Card, LinkButton } from '@/components/ui';
import type {
  DashboardRecommendationCategory,
  UpNextActionItem,
} from '@/lib/dashboardHelpers';

interface UpNextQueueCardProps {
  items: UpNextActionItem[];
  className?: string;
}

function CategoryIcon({ category }: { category: DashboardRecommendationCategory }) {
  const cls = 'w-3 h-3';
  switch (category) {
    case 'assessment':
      return <ClipboardCheck className={cls} aria-hidden="true" />;
    case 'revision':
      return <RotateCcw className={cls} aria-hidden="true" />;
    case 'next_topic':
      return <ArrowRight className={cls} aria-hidden="true" />;
    case 'roadmap':
    default:
      return <Compass className={cls} aria-hidden="true" />;
  }
}

export function UpNextQueueCard({ items, className = '' }: UpNextQueueCardProps) {
  return (
    <section
      aria-label="Personalized recommendations"
      className={`space-y-3 min-w-0 ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[18px] sm:text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-main)]">
            Recommendations
          </h2>
        </div>
        <LinkButton href="/assessments" variant="tertiary" size="sm">
          View assessments
        </LinkButton>
      </div>

      {items.length > 0 ? (
        <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {items.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="group min-h-[48px] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 hover:bg-[var(--bg-subtle)]/55 transition-colors duration-[140ms]"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={item.badgeVariant}
                    icon={<CategoryIcon category={item.category} />}
                  >
                    {item.categoryLabel}
                  </Badge>
                  <span className="text-[14px] font-medium text-[var(--text-main)] break-words">
                    {item.title}
                  </span>
                </div>
                {item.subtitle && (
                  <p className="text-[12px] text-[var(--text-muted)] line-clamp-1">
                    {item.subtitle}
                  </p>
                )}
              </div>

              <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--brand-text)] shrink-0">
                <span>{item.ctaLabel}</span>
                <ChevronRight
                  className="w-3.5 h-3.5 transition-transform duration-[140ms] group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          ))}
        </Card>
      ) : (
        <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
            Complete a topic assessment or log study notes to generate targeted gap and review recommendations.
          </p>
          <LinkButton href="/assessments" variant="secondary" size="sm" className="shrink-0">
            Open Assessments
          </LinkButton>
        </Card>
      )}
    </section>
  );
}
