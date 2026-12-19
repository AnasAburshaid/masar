'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import {
  Map,
  Plus,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  InlineAlert,
  LinkButton,
  PageHeader,
  SkeletonCard,
  Tabs,
  type TabItem,
} from '@/components/ui';
import { JourneyCatalogCard } from '@/components/journeys/JourneyCatalogCard';
import {
  JourneyDeleteModal,
  JourneyFormModal,
  JourneyImportModal,
} from '@/components/journeys/JourneyCatalogModals';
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

  const filterTabs: TabItem<JourneyFilter>[] = [
    { id: 'all', label: 'All', count: summary.total },
    { id: 'in_progress', label: 'Active', count: summary.active },
    { id: 'not_started', label: 'Not started', count: summary.notStarted },
    { id: 'completed', label: 'Completed', count: summary.completed },
  ];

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
      <PageHeader
        title="Learning Journeys"
        description={subtitleText}
        actions={
          <>
            <LinkButton href="/chat" variant="ghost" size="md">
              <Sparkles className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Plan with AI</span>
            </LinkButton>

            <Button
              variant="secondary"
              size="md"
              onClick={() => setIsImportOpen(true)}
            >
              <Upload className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Import PDF</span>
            </Button>

            <Button
              variant="primary"
              size="md"
              onClick={openCreateModal}
            >
              <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              <span>New Journey</span>
            </Button>
          </>
        }
      />

      {/* Error Banner */}
      {errorMessage && (
        <InlineAlert
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      )}

      {/* 2. Search & Status Filter Bar */}
      {!isLoading && journeys.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md min-w-0">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search journeys by title or description..."
              aria-label="Search learning journeys"
              className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25 focus:border-[var(--brand-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </div>

          <Tabs
            variant="segmented"
            ariaLabel="Filter journeys by status"
            items={filterTabs}
            value={statusFilter}
            onChange={setStatusFilter}
            className="self-start md:self-auto"
          />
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
            <SkeletonCard key={item} />
          ))}
        </div>
      ) : journeys.length === 0 ? (
        <EmptyState
          icon={<Map className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="Create your first learning journey"
          description="Break a technical goal into structured phases, modules, and study notes — manually, from a PDF syllabus, or with AI Mentor."
          actions={
            <>
              <Button variant="primary" size="md" onClick={openCreateModal}>
                <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                <span>Create Journey</span>
              </Button>
              <Button variant="secondary" size="md" onClick={() => setIsImportOpen(true)}>
                <Upload className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Import PDF</span>
              </Button>
              <LinkButton href="/chat" variant="ghost" size="md">
                <Sparkles className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Plan with AI</span>
              </LinkButton>
            </>
          }
        />
      ) : visibleJourneys.length === 0 ? (
        <Card variant="subtle" padding="md" className="text-center space-y-2.5">
          <p className="text-[13px] text-[var(--text-muted)]">
            No learning journeys match your current filter or search query.
          </p>
          <Button
            variant="secondary"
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
