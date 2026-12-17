'use client';

import React, { Suspense, use } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { TopicAssessmentWorkspace } from '@/components/assessments/TopicAssessmentWorkspace';

interface TopicAssessmentPageProps {
  params: Promise<{ topicId: string }>;
}

function TopicAssessmentPageInner({ params }: TopicAssessmentPageProps) {
  const unwrapped = use(params);
  const searchParams = useSearchParams();

  const topicId = Number.parseInt(unwrapped.topicId, 10);
  const journeyIdRaw = searchParams.get('journeyId');
  const parsedJourneyId = journeyIdRaw ? Number.parseInt(journeyIdRaw, 10) : NaN;
  const journeyId = Number.isFinite(parsedJourneyId) && parsedJourneyId > 0 ? parsedJourneyId : null;

  const attemptIdRaw = searchParams.get('attemptId');
  const parsedAttemptId = attemptIdRaw ? Number.parseInt(attemptIdRaw, 10) : NaN;
  const initialAttemptId =
    Number.isFinite(parsedAttemptId) && parsedAttemptId > 0 ? parsedAttemptId : null;

  return (
    <ProtectedRoute>
      <AppLayout>
        {!Number.isFinite(topicId) || topicId <= 0 ? (
          <div className="max-w-2xl mx-auto py-12">
            <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-rose-300 dark:border-rose-900/60 space-y-4">
              <h1 className="text-xl font-bold text-[var(--text-main)]">
                Invalid topic reference
              </h1>
              <p className="text-sm text-[var(--text-muted)]">
                Select a topic from one of your learning journeys to generate or take an MCQ assessment.
              </p>
              <Link
                href="/journeys"
                className="inline-flex px-4 py-2 rounded-xl bg-zinc-950 dark:bg-zinc-50 text-white dark:text-zinc-950 text-xs font-semibold"
              >
                Browse Journeys
              </Link>
            </div>
          </div>
        ) : (
          <TopicAssessmentWorkspace
            topicId={topicId}
            journeyId={journeyId}
            initialAttemptId={initialAttemptId}
          />
        )}
      </AppLayout>
    </ProtectedRoute>
  );
}

export default function TopicAssessmentPage({ params }: TopicAssessmentPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--brand-highlight)] border-t-transparent animate-spin" />
        </div>
      }
    >
      <TopicAssessmentPageInner params={params} />
    </Suspense>
  );
}
