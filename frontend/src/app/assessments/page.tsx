'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, MoreHorizontal, Play, Search, Trash2 } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  FormField,
  IconButton,
  InlineAlert,
  Input,
  LinkButton,
  ListRow,
  PageHeader,
  Select,
  SkeletonCard,
  SkeletonRow,
  Tabs,
} from '@/components/ui';
import { ApiError } from '@/services/api/errors';
import { assessmentService } from '@/services/api/assessments';
import { journeyService } from '@/services/api/journeys';
import type {
  AssessmentLibraryItem,
  AssessmentRecentAttemptItem,
} from '@/types/assessment';
import type { FullJourney, FullSection, FullTopicItem, Journey } from '@/types/journey';

type LibraryTab = 'saved' | 'attempts';

function AssessmentsHubContent() {
  const router = useRouter();
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [fullJourneyCache, setFullJourneyCache] = useState<Record<number, FullJourney>>({});
  const [savedAssessments, setSavedAssessments] = useState<AssessmentLibraryItem[]>([]);
  const [recentAttempts, setRecentAttempts] = useState<AssessmentRecentAttemptItem[]>([]);

  const [selectedJourneyId, setSelectedJourneyId] = useState<number | ''>('');
  const [selectedSectionId, setSelectedSectionId] = useState<number | ''>('');
  const [selectedTopicId, setSelectedTopicId] = useState<number | ''>('');

  const [activeTab, setActiveTab] = useState<LibraryTab>('saved');
  const [searchQuery, setSearchQuery] = useState('');
  const [journeyFilter, setJourneyFilter] = useState<string>('all');

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingTopicsTree, setIsLoadingTopicsTree] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AssessmentLibraryItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadFullJourneyTree = useCallback(
    async (journeyId: number, existingCache?: Record<number, FullJourney>) => {
      const cached = existingCache?.[journeyId] ?? fullJourneyCache[journeyId];
      if (cached) {
        const firstSection = cached.sections[0];
        const firstTopic = firstSection?.items[0];
        setSelectedSectionId(firstSection ? firstSection.id : '');
        setSelectedTopicId(firstTopic ? firstTopic.id : '');
        return;
      }

      setIsLoadingTopicsTree(true);
      try {
        const full = await journeyService.getFullJourney(journeyId);
        setFullJourneyCache((prev) => ({ ...prev, [journeyId]: full }));
        const firstSection = full.sections[0];
        const firstTopic = firstSection?.items[0];
        setSelectedSectionId(firstSection ? firstSection.id : '');
        setSelectedTopicId(firstTopic ? firstTopic.id : '');
      } catch (err: unknown) {
        setErrorBanner(
          err instanceof ApiError
            ? err.userMessage
            : 'Unable to load sections and topics for this journey.'
        );
      } finally {
        setIsLoadingTopicsTree(false);
      }
    },
    [fullJourneyCache]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [journeyList, library] = await Promise.all([
          journeyService.listJourneys(),
          assessmentService.getLibraryOverview(),
        ]);
        if (!active) return;
        setJourneys(journeyList);
        setSavedAssessments(library.assessments);
        setRecentAttempts(library.recent_attempts);

        if (journeyList.length > 0) {
          const defaultId = journeyList[0].id;
          setSelectedJourneyId(defaultId);
          setIsLoadingTopicsTree(true);
          try {
            const full = await journeyService.getFullJourney(defaultId);
            if (!active) return;
            setFullJourneyCache({ [defaultId]: full });
            const firstSection = full.sections[0];
            const firstTopic = firstSection?.items[0];
            setSelectedSectionId(firstSection ? firstSection.id : '');
            setSelectedTopicId(firstTopic ? firstTopic.id : '');
          } catch {
            // Keep journey selectable even if tree fetch fails
          } finally {
            if (active) setIsLoadingTopicsTree(false);
          }
        }
      } catch (err: unknown) {
        if (!active) return;
        setErrorBanner(
          err instanceof ApiError
            ? err.userMessage
            : 'Unable to load journeys and saved assessments.'
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const activeSections: FullSection[] = useMemo(() => {
    if (!selectedJourneyId) return [];
    return fullJourneyCache[Number(selectedJourneyId)]?.sections ?? [];
  }, [fullJourneyCache, selectedJourneyId]);

  const activeTopics: FullTopicItem[] = useMemo(() => {
    if (!selectedSectionId) return [];
    const found = activeSections.find((sec) => sec.id === Number(selectedSectionId));
    return found?.items ?? [];
  }, [activeSections, selectedSectionId]);

  const handleJourneyChange = (nextIdRaw: string) => {
    const nextId = nextIdRaw ? Number(nextIdRaw) : '';
    setSelectedJourneyId(nextId);
    setSelectedSectionId('');
    setSelectedTopicId('');
    if (nextId !== '') {
      void loadFullJourneyTree(Number(nextId));
    }
  };

  const handleSectionChange = (nextIdRaw: string) => {
    const nextId = nextIdRaw ? Number(nextIdRaw) : '';
    setSelectedSectionId(nextId);
    if (nextId === '') {
      setSelectedTopicId('');
      return;
    }
    const sec = activeSections.find((s) => s.id === Number(nextId));
    const firstTopic = sec?.items[0];
    setSelectedTopicId(firstTopic ? firstTopic.id : '');
  };

  const handleLaunchTopicAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTopicId) return;
    const query = selectedJourneyId ? `?journeyId=${selectedJourneyId}` : '';
    router.push(`/topics/${selectedTopicId}/assessment${query}`);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await assessmentService.deleteAssessment(deleteTarget.id);
      setSavedAssessments((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setRecentAttempts((prev) =>
        prev.filter((entry) => entry.assessment_id !== deleteTarget.id)
      );
      setDeleteTarget(null);
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Could not delete this assessment.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSaved = useMemo(() => {
    return savedAssessments.filter((item) => {
      if (journeyFilter !== 'all' && String(item.journey_id) !== journeyFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.topic_title.toLowerCase().includes(normalizedQuery) ||
        item.section_title.toLowerCase().includes(normalizedQuery) ||
        item.journey_title.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [savedAssessments, journeyFilter, normalizedQuery]);

  const filteredAttempts = useMemo(() => {
    return recentAttempts.filter((entry) => {
      if (journeyFilter !== 'all' && String(entry.journey_id) !== journeyFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        entry.assessment_title.toLowerCase().includes(normalizedQuery) ||
        entry.topic_title.toLowerCase().includes(normalizedQuery) ||
        entry.section_title.toLowerCase().includes(normalizedQuery) ||
        entry.journey_title.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [recentAttempts, journeyFilter, normalizedQuery]);

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <PageHeader
        title="Assessments"
        description="Configure topic-grounded multiple-choice checkpoints and track scores across your learning roadmaps."
      />

      {errorBanner && (
        <InlineAlert
          variant="error"
          message={errorBanner}
          onDismiss={() => setErrorBanner(null)}
        />
      )}

      {isLoading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <div className="space-y-2.5">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </div>
        </div>
      ) : (
        <>
          <Card padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-main)]">
                  Start or generate a topic assessment
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Select a roadmap topic to configure question count and difficulty.
                </p>
              </div>
              {selectedTopicId && (
                <Badge variant="neutral">
                  {activeTopics.find((t) => t.id === Number(selectedTopicId))?.title ?? 'Ready'}
                </Badge>
              )}
            </div>

            {journeys.length === 0 ? (
              <EmptyState
                title="No learning journeys yet"
                description="Create a learning journey with at least one topic before generating an assessment."
                actions={
                  <LinkButton href="/journeys" variant="primary" size="sm">
                    Go to Journeys
                  </LinkButton>
                }
              />
            ) : (
              <form
                onSubmit={handleLaunchTopicAssessment}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
              >
                <div className="md:col-span-3">
                  <FormField label="Journey" htmlFor="assess-journey">
                    <Select
                      id="assess-journey"
                      value={selectedJourneyId}
                      onChange={(e) => handleJourneyChange(e.target.value)}
                    >
                      {journeys.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.title}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>

                <div className="md:col-span-3">
                  <FormField label="Phase" htmlFor="assess-section">
                    <Select
                      id="assess-section"
                      disabled={isLoadingTopicsTree || activeSections.length === 0}
                      value={selectedSectionId}
                      onChange={(e) => handleSectionChange(e.target.value)}
                    >
                      {activeSections.length === 0 ? (
                        <option value="">
                          {isLoadingTopicsTree ? 'Loading phases...' : 'No phases'}
                        </option>
                      ) : (
                        activeSections.map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            {sec.title}
                          </option>
                        ))
                      )}
                    </Select>
                  </FormField>
                </div>

                <div className="md:col-span-4">
                  <FormField label="Topic" htmlFor="assess-topic">
                    <Select
                      id="assess-topic"
                      disabled={isLoadingTopicsTree || activeTopics.length === 0}
                      value={selectedTopicId}
                      onChange={(e) =>
                        setSelectedTopicId(e.target.value ? Number(e.target.value) : '')
                      }
                    >
                      {activeTopics.length === 0 ? (
                        <option value="">
                          {isLoadingTopicsTree ? 'Loading topics...' : 'No topics in phase'}
                        </option>
                      ) : (
                        activeTopics.map((topic) => (
                          <option key={topic.id} value={topic.id}>
                            {topic.title}
                          </option>
                        ))
                      )}
                    </Select>
                  </FormField>
                </div>

                <div className="md:col-span-2">
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={!selectedTopicId || isLoadingTopicsTree}
                    className="w-full"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open Quiz</span>
                  </Button>
                </div>
              </form>
            )}
          </Card>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <Tabs
                variant="underline"
                ariaLabel="Assessments library views"
                value={activeTab}
                onChange={(id) => setActiveTab(id)}
                items={[
                  { id: 'saved', label: 'Saved Assessments', count: savedAssessments.length },
                  { id: 'attempts', label: 'Attempt History', count: recentAttempts.length },
                ]}
              />

              <div className="flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center gap-2 shrink-0">
                <div className="relative w-full sm:w-52">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by topic or title..."
                    aria-label="Filter assessments by topic or title"
                    className="pl-8 h-9 text-xs"
                  />
                </div>

                {journeys.length > 1 && (
                  <Select
                    aria-label="Filter assessments by journey"
                    value={journeyFilter}
                    onChange={(e) => setJourneyFilter(e.target.value)}
                    className="w-full sm:w-44 h-9 text-xs shrink-0"
                  >
                    <option value="all">All journeys</option>
                    {journeys.map((j) => (
                      <option key={j.id} value={String(j.id)}>
                        {j.title}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
            </div>

            {activeTab === 'saved' ? (
              filteredSaved.length === 0 ? (
                <EmptyState
                  title={
                    savedAssessments.length === 0
                      ? 'No saved assessments yet'
                      : 'No matching assessments'
                  }
                  description={
                    savedAssessments.length === 0
                      ? 'Choose a topic above to generate your first multiple-choice checkpoint.'
                      : 'Try clearing the search query or switching the journey filter.'
                  }
                />
              ) : (
                <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {filteredSaved.map((item) => {
                    const topicHref = `/topics/${item.topic_id}/assessment${
                      item.journey_id ? `?journeyId=${item.journey_id}` : ''
                    }`;
                    return (
                      <ListRow
                        key={item.id}
                        title={
                          <span className="flex flex-wrap items-center gap-2">
                            <Link
                              href={topicHref}
                              className="font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] transition-colors"
                            >
                              {item.title}
                            </Link>
                            <Badge variant="neutral">
                              {item.total_questions}{' '}
                              {item.total_questions === 1 ? 'Q' : 'Qs'}
                            </Badge>
                          </span>
                        }
                        meta={
                          <span>
                            <span className="font-medium text-[var(--text-main)]">
                              {item.topic_title}
                            </span>
                            {item.section_title ? ` · ${item.section_title}` : ''}
                            {item.journey_title ? ` · ${item.journey_title}` : ''}
                          </span>
                        }
                        trailing={
                          <div className="flex items-center gap-2">
                            {item.latest_attempt ? (
                              <Link
                                href={`/assessments/attempts/${item.latest_attempt.id}?topicId=${item.topic_id}${
                                  item.journey_id ? `&journeyId=${item.journey_id}` : ''
                                }`}
                                className="hidden sm:inline-flex"
                                title="Review latest completed attempt"
                              >
                                <Badge variant={item.latest_attempt.passed ? 'success' : 'warning'}>
                                  {item.latest_attempt.score}/{item.latest_attempt.total_questions} (
                                  {Math.round(item.latest_attempt.percentage)}%)
                                </Badge>
                              </Link>
                            ) : (
                              <span className="hidden sm:inline-block text-xs text-[var(--text-subtle)]">
                                Not taken
                              </span>
                            )}

                            <LinkButton href={topicHref} variant="secondary" size="sm">
                              {item.completed_attempts_count > 0 ? 'Retake / Open' : 'Start'}
                            </LinkButton>

                            <DropdownMenu
                              label={`Options for ${item.title}`}
                              trigger={
                                <IconButton label={`Options for ${item.title}`} variant="ghost">
                                  <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                                </IconButton>
                              }
                            >
                              <DropdownMenuItem
                                danger
                                icon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                                onClick={() => setDeleteTarget(item)}
                              >
                                Delete assessment
                              </DropdownMenuItem>
                            </DropdownMenu>
                          </div>
                        }
                      />
                    );
                  })}
                </Card>
              )
            ) : filteredAttempts.length === 0 ? (
              <EmptyState
                title={
                  recentAttempts.length === 0
                    ? 'No completed attempts yet'
                    : 'No matching attempts'
                }
                description={
                  recentAttempts.length === 0
                    ? 'Complete an assessment to view scores, explanations, and tested concept mastery.'
                    : 'Try clearing the search query or switching the journey filter.'
                }
              />
            ) : (
              <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
                {filteredAttempts.map(
                  ({
                    attempt,
                    assessment_title,
                    topic_id,
                    topic_title,
                    section_title,
                    journey_id,
                    journey_title,
                  }) => {
                    const attemptHref = `/assessments/attempts/${attempt.id}?topicId=${topic_id}${
                      journey_id ? `&journeyId=${journey_id}` : ''
                    }`;
                    return (
                      <ListRow
                        key={attempt.id}
                        title={
                          <Link
                            href={attemptHref}
                            className="font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] transition-colors"
                          >
                            {assessment_title}
                          </Link>
                        }
                        meta={
                          <span>
                            <span className="font-medium text-[var(--text-main)]">
                              {topic_title}
                            </span>
                            {section_title ? ` · ${section_title}` : ''}
                            {journey_title ? ` · ${journey_title}` : ''}
                          </span>
                        }
                        trailing={
                          <div className="flex items-center gap-2.5">
                            <Badge variant={attempt.passed ? 'success' : 'warning'}>
                              {attempt.score}/{attempt.total_questions} (
                              {Math.round(attempt.percentage)}%)
                            </Badge>

                            {attempt.submitted_at && (
                              <span className="hidden sm:inline-block text-xs text-[var(--text-muted)] tabular-nums">
                                {new Date(attempt.submitted_at).toLocaleDateString(undefined, {
                                  dateStyle: 'medium',
                                })}
                              </span>
                            )}

                            <LinkButton href={attemptHref} variant="secondary" size="sm">
                              <span>Review</span>
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </LinkButton>
                          </div>
                        }
                      />
                    );
                  }
                )}
              </Card>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete assessment?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" and all recorded attempt history?`
            : ''
        }
        confirmLabel="Delete Assessment"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}

export default function AssessmentsPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <AssessmentsHubContent />
      </AppLayout>
    </ProtectedRoute>
  );
}
