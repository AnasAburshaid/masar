'use client';

import React, { Suspense, use } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { AssessmentResultView } from '@/components/assessments/AssessmentResultView';

interface AttemptResultPageProps {
  params: Promise<{ attemptId: string }>;
}

function AttemptResultPageInner({ params }: AttemptResultPageProps) {
  const unwrapped = use(params);
  const searchParams = useSearchParams();

  const attemptId = Number.parseInt(unwrapped.attemptId, 10);
  const topicRaw = searchParams.get('topicId');
  const parsedTopic = topicRaw ? Number.parseInt(topicRaw, 10) : NaN;
  const topicIdOverride =
    Number.isFinite(parsedTopic) && parsedTopic > 0 ? parsedTopic : null;

  const journeyRaw = searchParams.get('journeyId');
  const parsedJourney = journeyRaw ? Number.parseInt(journeyRaw, 10) : NaN;
  const journeyId =
    Number.isFinite(parsedJourney) && parsedJourney > 0 ? parsedJourney : null;

  return (
    <ProtectedRoute>
      <AppLayout>
        {!Number.isFinite(attemptId) || attemptId <= 0 ? (
          <div className="max-w-2xl mx-auto py-12">
            <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-rose-300 dark:border-rose-900/60 space-y-4">
              <h1 className="text-xl font-bold text-[var(--text-main)]">
                Invalid assessment attempt
              </h1>
              <p className="text-sm text-[var(--text-muted)]">
                Select an assessment from your Assessments hub to view past results or start a new attempt.
              </p>
              <Link
                href="/assessments"
                className="inline-flex px-4 py-2 rounded-xl bg-zinc-950 dark:bg-zinc-50 text-white dark:text-zinc-950 text-xs font-semibold"
              >
                Open Assessments
              </Link>
            </div>
          </div>
        ) : (
          <AssessmentResultView
            attemptId={attemptId}
            topicIdOverride={topicIdOverride}
            journeyId={journeyId}
          />
        )}
      </AppLayout>
    </ProtectedRoute>
  );
}

export default function AttemptResultPage({ params }: AttemptResultPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--brand-highlight)] border-t-transparent animate-spin" />
        </div>
      }
    >
      <AttemptResultPageInner params={params} />
    </Suspense>
  );
}
