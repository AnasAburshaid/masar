'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { JourneyCatalogCard } from '@/components/journeys/JourneyCatalogCard';
import {
  JourneyDeleteModal,
  JourneyFormModal,
  JourneyImportModal,
} from '@/components/journeys/JourneyCatalogModals';
import { Button, Card, EmptyState, LinkButton } from '@/components/ui';
import { journeyService } from '@/services/api/journeys';
import { progressService } from '@/services/api/progress';
import { ApiError } from '@/services/api/errors';
import type { Journey } from '@/types/journey';
import type { JourneyProgress } from '@/types/progress';
import type { JourneyFilter } from '@/lib/dashboardHelpers';
import {
  computeJourneyListSummary,
  filterAndSearchJourneys,
} from '@/lib/journeysHelpers';

function JourneysContent() {
  const router = useRouter();
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [progressByJourney, setProgressByJourney] = useState<Record<number, JourneyProgress>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Browsing filters
  const [statusFilter, setStatusFilter] = useState<JourneyFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Modal states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingJourney, setEditingJourney] = useState<Journey | null>(null);
  const [deletingJourney, setDeletingJourney] = useState<Journey | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const loadJourneys = useCallback(async () => {
    setErrorMessage(null);
    try {
      const data = await journeyService.listJourneys();
      setJourneys(data);

      const entries = await Promise.all(
        data.map(async (j) => {
          const p = await progressService.getJourneyProgress(j.id).catch(() => null);
          return [j.id, p] as const;
        })
      );
      const map: Record<number, JourneyProgress> = {};
      for (const [id, p] of entries) {
        if (p) map[id] = p;
      }
      setProgressByJourney(map);
    } catch (err: unknown) {
      setErrorMessage(err instanceof ApiError ? err.userMessage : 'Failed to load journeys.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function initLoad() {
      try {
        const data = await journeyService.listJourneys();
        if (isCancelled) return;
        setJourneys(data);

        const entries = await Promise.all(
          data.map(async (j) => {
            const p = await progressService.getJourneyProgress(j.id).catch(() => null);
            return [j.id, p] as const;
          })
        );
        if (isCancelled) return;
        const map: Record<number, JourneyProgress> = {};
        for (const [id, p] of entries) {
          if (p) map[id] = p;
        }
        setProgressByJourney(map);
      } catch (err: unknown) {
        if (!isCancelled) {
          setErrorMessage(err instanceof ApiError ? err.userMessage : 'Failed to load journeys.');
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    void initLoad();
    return () => {
      isCancelled = true;
    };
  }, []);

  const summary = useMemo(
    () => computeJourneyListSummary(journeys, progressByJourney),
    [journeys, progressByJourney]
  );

  const visibleJourneys = useMemo(
    () => filterAndSearchJourneys(journeys, progressByJourney, statusFilter, searchQuery),
    [journeys, progressByJourney, statusFilter, searchQuery]
  );

  const filterTabs: Array<{ key: JourneyFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: summary.total },
    { key: 'in_progress', label: 'Active', count: summary.active },
    { key: 'not_started', label: 'Not started', count: summary.notStarted },
    { key: 'completed', label: 'Completed', count: summary.completed },
  ];

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % filterTabs.length;
    else if (event.key === 'ArrowLeft')
      nextIndex = (index - 1 + filterTabs.length) % filterTabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = filterTabs.length - 1;
    else return;

    event.preventDefault();
    setStatusFilter(filterTabs[nextIndex].key);
    tabRefs.current[nextIndex]?.focus();
  };

  const openCreateModal = () => {
    setEditingJourney(null);
    setIsFormOpen(true);
  };

  const openEditModal = (journey: Journey) => {
    setEditingJourney(journey);
    setIsFormOpen(true);
  };

  const subtitleText =
    journeys.length === 0
      ? 'Organize roadmaps into phases, modules, projects, and study notes.'
      : `${summary.total} ${summary.total === 1 ? 'roadmap' : 'roadmaps'} · ${summary.active} active · ${summary.completed} completed`;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-24 sm:pb-12 min-w-0">
      {/* 1. Compact Header with Clear Visual Action Hierarchy */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-[var(--text-main)]">
            Learning Journeys
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[var(--text-muted)]">
            {subtitleText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <LinkButton href="/chat" variant="tertiary" size="md">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
              />
            </svg>
            <span>Plan with AI</span>
          </LinkButton>

          <Button
            variant="secondary"
            size="md"
            onClick={() => setIsImportOpen(true)}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
              />
            </svg>
            <span>Import PDF</span>
          </Button>

          <Button
            variant="primary"
            size="md"
            onClick={openCreateModal}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M12 4v16m8-8H4" />
            </svg>
            <span>New Journey</span>
          </Button>
        </div>
      </header>

      {/* Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-[var(--status-danger-bg)] border border-[var(--border-subtle)] text-xs text-[var(--status-danger-text)] flex items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          <Button variant="danger" size="sm" onClick={() => setErrorMessage(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* 2. Search & Status Filter Bar */}
      {!isLoading && journeys.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md min-w-0">
            <svg
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
              />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search journeys by title, topic, or skill..."
              aria-label="Search learning journeys"
              className="w-full min-h-[40px] pl-10 pr-9 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs sm:text-[13px] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25 focus:border-[var(--brand-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Filter journeys by status"
            className="max-w-full inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] self-start md:self-auto"
          >
            {filterTabs.map((tab, idx) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setStatusFilter(tab.key)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-[background-color,color] duration-150 cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--brand-text)] font-semibold'
                      : 'text-[var(--text-on-subtle)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Main Catalog Content */}
      {isLoading ? (
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
          aria-busy="true"
          aria-label="Loading journeys"
        >
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 animate-pulse h-52"
            >
              <div className="flex items-center gap-2">
                <div className="h-5 w-16 rounded-full bg-[var(--bg-subtle)]" />
                <div className="h-4 w-20 rounded bg-[var(--bg-subtle)]" />
              </div>
              <div className="space-y-2">
                <div className="h-5 w-2/3 rounded bg-[var(--bg-subtle)]" />
                <div className="h-3.5 w-full rounded bg-[var(--bg-subtle)]" />
              </div>
              <div className="pt-4 border-t border-[var(--border-subtle)] flex justify-between">
                <div className="h-4 w-28 rounded bg-[var(--bg-subtle)]" />
                <div className="h-4 w-16 rounded bg-[var(--bg-subtle)]" />
              </div>
            </div>
          ))}
        </div>
      ) : journeys.length === 0 ? (
        <EmptyState
          icon={
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.8}
                d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
              />
            </svg>
          }
          title="Create your first learning journey"
          description="Break a technical goal into structured phases, modules, and study notes — manually, from a PDF syllabus, or with AI Mentor."
          actions={
            <>
              <Button variant="primary" size="md" onClick={openCreateModal}>
                Create Journey
              </Button>
              <Button variant="secondary" size="md" onClick={() => setIsImportOpen(true)}>
                Import PDF
              </Button>
              <LinkButton href="/chat" variant="tertiary" size="md">
                Plan with AI Mentor
              </LinkButton>
            </>
          }
        />
      ) : visibleJourneys.length === 0 ? (
        <Card variant="subtle" padding="md" className="text-center space-y-2.5">
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            No learning journeys match your current filter or search query.
          </p>
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => {
              setStatusFilter('all');
              setSearchQuery('');
            }}
          >
            Reset filters
          </Button>
        </Card>
      ) : (
        <div
          className={`grid grid-cols-1 gap-4 ${
            visibleJourneys.length > 1 ? 'md:grid-cols-2' : 'max-w-2xl'
          }`}
        >
          {visibleJourneys.map((journey) => (
            <JourneyCatalogCard
              key={journey.id}
              journey={journey}
              progress={progressByJourney[journey.id]}
              onEdit={openEditModal}
              onDelete={setDeletingJourney}
            />
          ))}
        </div>
      )}

      {/* Modals */}
      {isFormOpen && (
        <JourneyFormModal
          key={editingJourney ? `edit-${editingJourney.id}` : 'create-journey'}
          editingJourney={editingJourney}
          onClose={() => {
            setIsFormOpen(false);
            setEditingJourney(null);
          }}
          onSaved={loadJourneys}
        />
      )}

      <JourneyDeleteModal
        journey={deletingJourney}
        onClose={() => setDeletingJourney(null)}
        onDeleted={loadJourneys}
        onError={(msg) => setErrorMessage(msg)}
      />

      {isImportOpen && (
        <JourneyImportModal
          onClose={() => setIsImportOpen(false)}
          onGenerated={(id) => router.push(`/journeys/${id}`)}
        />
      )}
    </div>
  );
}

export default function JourneysPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <JourneysContent />
      </AppLayout>
    </ProtectedRoute>
  );
}
