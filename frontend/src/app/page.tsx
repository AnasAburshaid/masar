'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

type PreviewTab = 'roadmap' | 'mentor' | 'profile';

interface PreviewTopic {
  id: string;
  title: string;
  completed: boolean;
}

const INITIAL_TOPICS: PreviewTopic[] = [
  { id: 't1', title: 'Cache-aside vs. write-through strategies', completed: true },
  { id: 't2', title: 'Eviction policies & TTL jitter', completed: true },
  { id: 't3', title: 'Consistent hashing across Redis shards', completed: false },
];

export default function HomePage() {
  const { isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<PreviewTab>('roadmap');
  const [topics, setTopics] = useState<PreviewTopic[]>(INITIAL_TOPICS);
  const [proposalStatus, setProposalStatus] = useState<'pending' | 'approved' | 'dismissed'>('pending');
  const [skillStatus, setSkillStatus] = useState<'pending' | 'confirmed' | 'dismissed'>('pending');

  const completedCount = topics.filter((t) => t.completed).length;
  const completionPct = Math.round((completedCount / topics.length) * 100);

  const toggleTopic = (id: string) => {
    setTopics((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  return (
    <div className="flex-1 flex flex-col bg-[var(--bg-page)]">
      {/* Focused Hero + Interactive Workspace Preview */}
      <section className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-16 sm:pt-20 sm:pb-20 flex flex-col items-center text-center">
        <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-[-0.03em] text-[var(--text-main)] leading-[1.08] max-w-3xl text-balance">
          Master technical skills with a clear roadmap.
        </h1>

        <p className="mt-5 text-base sm:text-lg text-[var(--text-muted)] max-w-xl leading-relaxed">
          Organize your learning into structured journeys, keep notes in context, and get AI mentorship you control.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {isAuthenticated ? (
            <Link
              href="/dashboard"
              className="px-6 py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 font-semibold text-sm active:scale-[0.98] transition-all"
            >
              Open dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/register"
                className="px-6 py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 font-semibold text-sm active:scale-[0.98] transition-all"
              >
                Start learning free
              </Link>
              <Link
                href="/login"
                className="px-6 py-3 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)] font-semibold text-sm border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all"
              >
                Sign in
              </Link>
            </>
          )}
        </div>

        {/* Interactive Product Preview */}
        <div className="mt-12 w-full max-w-3xl text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[0_24px_60px_-15px_rgba(9,9,11,0.08)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Interactive preview
            </span>

            <div
              role="tablist"
              aria-label="Workspace preview"
              className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-page)] border border-[var(--border-subtle)]"
            >
              {(['roadmap', 'mentor', 'profile'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                    activeTab === tab
                      ? 'bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {tab === 'mentor' ? 'AI Mentor' : tab}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 sm:p-6 min-h-[250px] flex flex-col justify-center">
            {activeTab === 'roadmap' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-[var(--text-main)]">
                    Distributed Backend Systems
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {completionPct}% complete ({completedCount}/{topics.length})
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>

                <div className="space-y-2">
                  {topics.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => toggleTopic(topic.id)}
                      className="w-full text-left flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                          topic.completed
                            ? 'bg-emerald-600 border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500 text-white dark:text-zinc-950'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                        }`}
                      >
                        {topic.completed && (
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.8} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </span>
                      <span
                        className={`text-sm ${
                          topic.completed
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-main)] font-medium'
                        }`}
                      >
                        {topic.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'mentor' && (
              <div className="space-y-4">
                <p className="text-sm text-[var(--text-muted)]">
                  &ldquo;Add <strong className="text-[var(--text-main)] font-medium">Consistent Hashing</strong> before Pub/Sub to close your distributed caching gap.&rdquo;
                </p>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-main)]">
                      Proposed topic: Consistent Hashing &amp; Failover
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {proposalStatus === 'approved'
                        ? 'Added to your roadmap.'
                        : proposalStatus === 'dismissed'
                          ? 'Proposal dismissed.'
                          : 'Waiting for your approval before modifying your journey.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setProposalStatus('approved')}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 transition-colors cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => setProposalStatus('dismissed')}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] transition-colors cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {['Python', 'FastAPI', 'PostgreSQL', 'Goal: Distributed Systems'].map((item) => (
                    <span
                      key={item}
                      className="px-3 py-1 rounded-lg text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)]"
                    >
                      {item}
                    </span>
                  ))}
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-main)]">
                      Extracted from notes: Redis Caching
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {skillStatus === 'confirmed'
                        ? 'Confirmed and saved to your profile.'
                        : skillStatus === 'dismissed'
                          ? 'Removed from suggestions.'
                          : 'Confirm to personalize future AI recommendations.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSkillStatus('confirmed')}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 transition-colors cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setSkillStatus('dismissed')}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] transition-colors cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Core Pillars Strip */}
      <section className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-10">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-main)]">
              Structured Roadmaps
            </h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Break any engineering domain into journeys, sections, topics, and study notes.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-main)]">
              AI Mentor You Control
            </h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Get next-step guidance and roadmap updates you approve before anything changes.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-main)]">
              Knowledge Profile
            </h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Save confirmed skills and extract topics from PDFs so advice matches your level.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
