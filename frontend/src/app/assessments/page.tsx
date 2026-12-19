'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { ApiError } from '@/services/api/errors';
import { assessmentService } from '@/services/api/assessments';
import { journeyService } from '@/services/api/journeys';
import { sectionService } from '@/services/api/sections';
import { topicService } from '@/services/api/topics';
import type { Assessment, AssessmentAttemptSummary } from '@/types/assessment';
import type { Journey, Section, Topic } from '@/types/journey';

interface RecentAttemptEntry {
  attempt: AssessmentAttemptSummary;
  assessment: Assessment;
}

function AssessmentsHubContent() {
  const router = useRouter();
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [savedAssessments, setSavedAssessments] = useState<Assessment[]>([]);
  const [recentAttempts, setRecentAttempts] = useState<RecentAttemptEntry[]>([]);

  const [selectedJourneyId, setSelectedJourneyId] = useState<number | ''>('');
  const [selectedSectionId, setSelectedSectionId] = useState<number | ''>('');
  const [selectedTopicId, setSelectedTopicId] = useState<number | ''>('');

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingSections, setIsLoadingSections] = useState(false);
  const [isLoadingTopics, setIsLoadingTopics] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      try {
        const [journeyList, assessmentList] = await Promise.all([
          journeyService.listJourneys(),
          assessmentService.listUserAssessments(),
        ]);
        if (!active) return;
        setJourneys(journeyList);
        setSavedAssessments(assessmentList);
        if (journeyList.length > 0) {
          setSelectedJourneyId(journeyList[0].id);
        }

        if (assessmentList.length > 0) {
          const attemptsLists = await Promise.all(
            assessmentList.map(async (assessment) => {
              const attempts = await assessmentService.listAttempts(assessment.id).catch(() => []);
              return attempts.map((attempt) => ({ attempt, assessment }));
            })
          );
          if (!active) return;
          const flattened = attemptsLists
            .flat()
            .filter((entry) => entry.attempt.status === 'completed')
            .sort((a, b) => {
              const timeA = a.attempt.submitted_at ? new Date(a.attempt.submitted_at).getTime() : 0;
              const timeB = b.attempt.submitted_at ? new Date(b.attempt.submitted_at).getTime() : 0;
              return timeB - timeA;
            });
          setRecentAttempts(flattened);
        } else {
          setRecentAttempts([]);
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
    void loadInitial();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedJourneyId) return;
    let active = true;
    async function loadSections() {
      setIsLoadingSections(true);
      setSections([]);
      setTopics([]);
      setSelectedSectionId('');
      setSelectedTopicId('');
      try {
        const list = await sectionService.listSections(Number(selectedJourneyId));
        if (!active) return;
        setSections(list);
        if (list.length > 0) {
          setSelectedSectionId(list[0].id);
        }
      } catch (err: unknown) {
        if (!active) return;
        setErrorBanner(
          err instanceof ApiError ? err.userMessage : 'Unable to load sections for this journey.'
        );
      } finally {
        if (active) setIsLoadingSections(false);
      }
    }
    void loadSections();
    return () => {
      active = false;
    };
  }, [selectedJourneyId]);

  useEffect(() => {
    if (!selectedSectionId) return;
    let active = true;
    async function loadTopics() {
      setIsLoadingTopics(true);
      setTopics([]);
      setSelectedTopicId('');
      try {
        const list = await topicService.listTopics(Number(selectedSectionId));
        if (!active) return;
        setTopics(list);
        if (list.length > 0) {
          setSelectedTopicId(list[0].id);
        }
      } catch (err: unknown) {
        if (!active) return;
        setErrorBanner(
          err instanceof ApiError ? err.userMessage : 'Unable to load topics for this section.'
        );
      } finally {
        if (active) setIsLoadingTopics(false);
      }
    }
    void loadTopics();
    return () => {
      active = false;
    };
  }, [selectedSectionId]);

  const handleLaunchTopicAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTopicId) return;
    const query = selectedJourneyId ? `?journeyId=${selectedJourneyId}` : '';
    router.push(`/topics/${selectedTopicId}/assessment${query}`);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-main)]">
          Topic Assessments
        </h1>
        <p className="text-sm text-[var(--text-muted)] max-w-2xl leading-relaxed">
          Test your understanding of any roadmap topic with AI-generated multiple-choice quizzes grounded in your study notes.
        </p>
      </div>

      {errorBanner && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-6 h-64 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
          <div className="lg:col-span-6 h-64 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Topic Picker Launcher */}
          <form
            onSubmit={handleLaunchTopicAssessment}
            className="lg:col-span-6 p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--text-main)]">
                Choose a topic to assess
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Select a journey, section, and topic to generate or open an assessment.
              </p>
            </div>

            {journeys.length === 0 ? (
              <div className="py-8 px-4 rounded-xl border border-dashed border-[var(--border-subtle)] text-center space-y-3">
                <p className="text-sm font-medium text-[var(--text-main)]">
                  No learning journeys found yet
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Create a journey with at least one topic before generating an assessment.
                </p>
                <Link
                  href="/journeys"
                  className="inline-flex px-4 py-2 rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold transition-colors"
                >
                  Go to Journeys
                </Link>
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="assess-journey"
                      className="block text-xs font-semibold text-[var(--text-main)]"
                    >
                      Journey
                    </label>
                    <select
                      id="assess-journey"
                      value={selectedJourneyId}
                      onChange={(e) =>
                        setSelectedJourneyId(e.target.value ? Number(e.target.value) : '')
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                    >
                      {journeys.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="assess-section"
                      className="block text-xs font-semibold text-[var(--text-main)]"
                    >
                      Section
                    </label>
                    <select
                      id="assess-section"
                      disabled={isLoadingSections || sections.length === 0}
                      value={selectedSectionId}
                      onChange={(e) =>
                        setSelectedSectionId(e.target.value ? Number(e.target.value) : '')
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-sm text-[var(--text-main)] disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                    >
                      {sections.length === 0 ? (
                        <option value="">
                          {isLoadingSections ? 'Loading sections...' : 'No sections in this journey'}
                        </option>
                      ) : (
                        sections.map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            {sec.title}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="assess-topic"
                      className="block text-xs font-semibold text-[var(--text-main)]"
                    >
                      Topic
                    </label>
                    <select
                      id="assess-topic"
                      disabled={isLoadingTopics || topics.length === 0}
                      value={selectedTopicId}
                      onChange={(e) =>
                        setSelectedTopicId(e.target.value ? Number(e.target.value) : '')
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-sm text-[var(--text-main)] disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[var(--brand-soft)] focus:border-[var(--brand-accent)]"
                    >
                      {topics.length === 0 ? (
                        <option value="">
                          {isLoadingTopics ? 'Loading topics...' : 'No topics in this section'}
                        </option>
                      ) : (
                        topics.map((topic) => (
                          <option key={topic.id} value={topic.id}>
                            {topic.title}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!selectedTopicId}
                  className="w-full py-2.5 px-4 rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-white dark:text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Open Topic Assessment
                </button>
              </>
            )}
          </form>

          {/* Saved Assessments Library */}
          <div className="lg:col-span-6 p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text-main)]">
                Your generated assessments
              </h2>
              <span className="text-xs font-medium tabular-nums px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                {savedAssessments.length}
              </span>
            </div>

            {savedAssessments.length === 0 ? (
              <div className="py-10 px-4 rounded-xl border border-dashed border-[var(--border-subtle)] text-center space-y-1.5">
                <p className="text-sm font-medium text-[var(--text-main)]">
                  No assessments saved yet
                </p>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Pick a topic on the left or click &ldquo;Assess&rdquo; beside any topic inside a Journey to create one.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {savedAssessments.map((assessment) => (
                  <li
                    key={assessment.id}
                    className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] hover:border-[var(--brand-border)] flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-[var(--text-main)] break-words">
                        {assessment.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        {assessment.total_questions}{' '}
                        {assessment.total_questions === 1 ? 'question' : 'questions'}
                      </p>
                    </div>
                    <Link
                      href={`/topics/${assessment.topic_id}/assessment`}
                      className="px-3.5 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-main)] shrink-0 transition-colors"
                    >
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Completed Assessment Attempts History */}
      {!isLoading && recentAttempts.length > 0 && (
        <section className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--text-main)]">
              Recent completed attempts
            </h2>
            <span className="text-xs font-medium tabular-nums px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
              {recentAttempts.length}
            </span>
          </div>

          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentAttempts.map(({ attempt, assessment }) => (
              <li
                key={attempt.id}
                className="p-4 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium text-[var(--text-main)] break-words">
                    {assessment.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                    <span
                      className={`font-semibold ${
                        attempt.passed
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {attempt.score}/{attempt.total_questions} ({Math.round(attempt.percentage)}%)
                    </span>
                    {attempt.submitted_at && (
                      <span className="text-[var(--text-muted)]">
                        {new Date(attempt.submitted_at).toLocaleDateString(undefined, {
                          dateStyle: 'medium',
                        })}
                      </span>
                    )}
                  </div>
                </div>
                <Link
                  href={`/assessments/attempts/${attempt.id}?topicId=${assessment.topic_id}`}
                  className="px-3.5 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-main)] shrink-0 transition-colors"
                >
                  Review
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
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
