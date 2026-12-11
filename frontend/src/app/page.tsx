'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

type PreviewTab = 'roadmap' | 'mentor' | 'profile';

interface PreviewTopic {
  id: string;
  title: string;
  noteCount: number;
  completed: boolean;
}

const INITIAL_PREVIEW_TOPICS: PreviewTopic[] = [
  { id: 't1', title: 'Cache-aside vs. write-through strategies', noteCount: 2, completed: true },
  { id: 't2', title: 'Eviction policies, TTL jitter & stampede prevention', noteCount: 1, completed: true },
  { id: 't3', title: 'Consistent hashing across Redis shards', noteCount: 0, completed: false },
  { id: 't4', title: 'Pub/Sub vs. Redis Streams for event delivery', noteCount: 1, completed: false },
];

export default function HomePage() {
  const { isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<PreviewTab>('roadmap');
  const [topics, setTopics] = useState<PreviewTopic[]>(INITIAL_PREVIEW_TOPICS);
  const [proposalState, setProposalState] = useState<'pending' | 'approved' | 'dismissed'>('pending');
  const [skillState, setSkillState] = useState<'pending' | 'confirmed' | 'dismissed'>('pending');

  const completedCount = topics.filter((t) => t.completed).length;
  const completionPct = Math.round((completedCount / topics.length) * 100);

  const togglePreviewTopic = (id: string) => {
    setTopics((prev) =>
      prev.map((topic) => (topic.id === id ? { ...topic, completed: !topic.completed } : topic))
    );
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* Hero Section: Editorial Split + Live Interactive Workspace Preview */}
      <section className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-page)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-20 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Column: Core Thesis & Primary Actions */}
            <div className="lg:col-span-6 space-y-6">
              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-[-0.03em] text-[var(--text-main)] leading-[1.08] text-balance">
                Turn scattered developer learning into a clear path forward.
              </h1>

              <p className="text-base sm:text-lg text-[var(--text-muted)] max-w-xl leading-relaxed">
                Organize technical roadmaps into structured sections and topics, keep study notes in context, and learn with an AI mentor that adapts to what you already know—without ever changing your progress behind your back.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {isAuthenticated ? (
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-semibold text-sm shadow-sm active:scale-[0.98] transition-all"
                  >
                    <span>Open Dashboard</span>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/register"
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-semibold text-sm shadow-sm active:scale-[0.98] transition-all"
                    >
                      <span>Start your first journey</span>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>
                    <Link
                      href="/login"
                      className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)] font-semibold text-sm border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all"
                    >
                      Sign in
                    </Link>
                  </>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Roadmaps, notes &amp; PDFs in one place
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Human-approved AI updates
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Light &amp; dark workspace
                </span>
              </div>
            </div>

            {/* Right Column: Interactive Workspace Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.08)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] overflow-hidden">
                {/* Preview Window Header & Mode Tabs */}
                <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--text-main)]">Workspace Preview</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium">
                      Interactive
                    </span>
                  </div>

                  <div role="tablist" aria-label="Workspace preview modes" className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'roadmap'}
                      onClick={() => setActiveTab('roadmap')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        activeTab === 'roadmap'
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      Roadmap
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'mentor'}
                      onClick={() => setActiveTab('mentor')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        activeTab === 'mentor'
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      AI Mentor
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'profile'}
                      onClick={() => setActiveTab('profile')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        activeTab === 'profile'
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      Knowledge Profile
                    </button>
                  </div>
                </div>

                {/* Preview Body */}
                <div className="p-5 sm:p-6 min-h-[340px] flex flex-col justify-between">
                  {activeTab === 'roadmap' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            Journey: Distributed Backend Systems
                          </p>
                          <h2 className="text-base font-semibold text-[var(--text-main)] mt-0.5">
                            Section 2: Caching &amp; High-Throughput Data
                          </h2>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-sm font-bold tabular-nums text-[var(--text-main)]">
                            {completionPct}%
                          </span>
                          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {completedCount} of {topics.length} topics
                          </p>
                        </div>
                      </div>

                      <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                          style={{ width: `${completionPct}%` }}
                        />
                      </div>

                      <div className="space-y-2 pt-1">
                        {topics.map((topic) => (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => togglePreviewTopic(topic.id)}
                            className="w-full text-left flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-emerald-500/50 transition-colors cursor-pointer group"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                                  topic.completed
                                    ? 'bg-emerald-600 border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500 text-white dark:text-slate-950'
                                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] group-hover:border-emerald-500'
                                }`}
                              >
                                {topic.completed && (
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                                  </svg>
                                )}
                              </span>
                              <span
                                className={`text-sm truncate ${
                                  topic.completed
                                    ? 'line-through text-[var(--text-muted)]'
                                    : 'text-[var(--text-main)] font-medium'
                                }`}
                              >
                                {topic.title}
                              </span>
                            </div>
                            {topic.noteCount > 0 && (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)] shrink-0">
                                {topic.noteCount} {topic.noteCount === 1 ? 'note' : 'notes'}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>

                      <p className="text-[11px] text-[var(--text-muted)] pt-1">
                        Tip: Click any topic above to test real-time progress tracking.
                      </p>
                    </div>
                  )}

                  {activeTab === 'mentor' && (
                    <div className="space-y-4">
                      <div className="rounded-xl bg-[var(--bg-subtle)] px-4 py-3 text-sm text-[var(--text-main)]">
                        <span className="text-xs font-semibold text-[var(--text-muted)] block mb-1">You</span>
                        I keep getting confused about how Redis distributes keys when a node goes down. Should I add a topic before Pub/Sub?
                      </div>

                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 space-y-3">
                        <div>
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 block mb-1">
                            Masar Mentor
                          </span>
                          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                            Since you have completed eviction policies (50% through Caching), learning <strong className="text-[var(--text-main)] font-medium">Consistent Hashing &amp; Failover</strong> next will bridge that gap cleanly. Here is a proposed update for your approval:
                          </p>
                        </div>

                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--text-main)]">
                              Proposed Action: Add Topic &amp; Refresher Note
                            </span>
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${
                                proposalState === 'approved'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : proposalState === 'dismissed'
                                    ? 'bg-slate-500/15 text-[var(--text-muted)]'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {proposalState === 'approved'
                                ? 'Approved'
                                : proposalState === 'dismissed'
                                  ? 'Dismissed'
                                  : 'Awaiting Review'}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            Add &ldquo;Consistent Hashing &amp; Node Failover&rdquo; to Section 2 with a practical lab note.
                          </p>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setProposalState('approved')}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 transition-colors cursor-pointer"
                            >
                              Approve &amp; Apply
                            </button>
                            <button
                              type="button"
                              onClick={() => setProposalState('dismissed')}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] transition-colors cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === 'profile' && (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-base font-semibold text-[var(--text-main)]">
                          Personal Learning Knowledge Profile
                        </h2>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          Your mentor tailors explanations to confirmed skills and lets you review AI suggestions.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <span className="text-xs font-semibold text-[var(--text-muted)] block">
                          Confirmed Skills &amp; Goals
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {['Python (Intermediate)', 'FastAPI', 'PostgreSQL', 'Goal: Distributed Systems'].map((skill) => (
                            <span
                              key={skill}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)]"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-main)]">
                            Extracted from Architecture_Notes.pdf
                          </span>
                          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-md">
                            {skillState === 'pending'
                              ? 'Needs Confirmation'
                              : skillState === 'confirmed'
                                ? 'Added to Profile'
                                : 'Removed'}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">
                          Detected topic: <strong className="text-[var(--text-main)] font-medium">Redis Caching Patterns</strong>. Confirm to include this in future AI recommendations.
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSkillState('confirmed')}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 transition-colors cursor-pointer"
                          >
                            Confirm Skill
                          </button>
                          <button
                            type="button"
                            onClick={() => setSkillState('dismissed')}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] transition-colors cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Section (Asymmetric Bento Layout) */}
      <section id="features" className="py-16 sm:py-24 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text-main)]">
              Everything you need to stay consistent on complex technical topics.
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
              Built for self-taught engineers, bootcamp graduates, and senior developers picking up new domains.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Primary Feature Block (Spans 7 cols) */}
            <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-7 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3 max-w-lg">
                <h3 className="text-xl font-semibold text-[var(--text-main)]">
                  Structured Roadmaps &amp; Contextual Notes
                </h3>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  Break any subject into Journeys, Sections, and Topics. Attach study notes, code snippets, and project ideas directly to each topic so your research stays where you learn—not buried in browser tabs.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 block">Journeys</span>
                  <span className="text-xs text-[var(--text-muted)] mt-1 block">High-level goals</span>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                  <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 block">Sections</span>
                  <span className="text-xs text-[var(--text-muted)] mt-1 block">Ordered modules</span>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                  <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 block">Topics &amp; Notes</span>
                  <span className="text-xs text-[var(--text-muted)] mt-1 block">Actionable mastery</span>
                </div>
              </div>
            </div>

            {/* Secondary Feature Block (Spans 5 cols) */}
            <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-7 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <h3 className="text-xl font-semibold text-[var(--text-main)]">
                  Adaptive Progress &amp; Gap Detection
                </h3>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  Your dashboard tracks real completion percentages across every section and surfaces knowledge gaps when notes or goals reveal missing prerequisites.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-main)]">Suggested Next Focus</span>
                  <span className="text-amber-700 dark:text-amber-300 font-medium">Prerequisite Gap</span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Review async event loops before diving into WebSocket scaling patterns.
                </p>
              </div>
            </div>

            {/* Bottom Full-Width Split Feature */}
            <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-7 sm:p-8 space-y-3">
              <h3 className="text-xl font-semibold text-[var(--text-main)]">
                PDF, Markdown &amp; Text Analysis
              </h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Upload course syllabi, technical articles, or resumes. Summarize key concepts instantly and extract skills into your Knowledge Profile with one click.
              </p>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-7 sm:p-8 space-y-3">
              <h3 className="text-xl font-semibold text-[var(--text-main)]">
                Personal Learning Knowledge Profile
              </h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Stop getting beginner-level answers when you already know the basics. Maintain a private catalog of your confirmed skills, struggles, and goals so every AI recommendation meets you at your actual level.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Human-in-the-Loop Mentorship Section */}
      <section id="mentorship" className="py-16 sm:py-24 bg-[var(--bg-page)] border-b border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-main)]">
                An AI mentor that proposes changes—never overwrites your work.
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                Asking a question about a topic does not mean you have mastered it. Masar&apos;s AI assistant can draft entire roadmaps, add refresher topics, or suggest study notes, but every change arrives as a transparent proposal that you review, approve, or reject.
              </p>
            </div>
            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                <p className="text-sm font-semibold text-[var(--text-main)]">Transparent Action Plans</p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Inspect every topic or note the AI wants to create before it touches your roadmap.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                <p className="text-sm font-semibold text-[var(--text-main)]">Honest Progress Tracking</p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Topics are only marked complete when you explicitly confirm your mastery.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sequential 3-Step Workflow Section */}
      <section id="workflow" className="py-16 sm:py-24 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-main)]">
              How a learning cycle works in Masar
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-muted)]">
              Go from an overwhelming topic list to steady, measurable progress in three steps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-3">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-sm font-bold tabular-nums">
                1
              </span>
              <h3 className="text-lg font-semibold text-[var(--text-main)]">Map your learning path</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Create a journey manually, upload a syllabus PDF, or ask the AI Mentor to draft a structured roadmap for your target stack.
              </p>
            </div>

            <div className="space-y-3">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-sm font-bold tabular-nums">
                2
              </span>
              <h3 className="text-lg font-semibold text-[var(--text-main)]">Study &amp; capture notes</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Work through topics one section at a time, attach Markdown notes and questions, and check off concepts as you truly master them.
              </p>
            </div>

            <div className="space-y-3">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-sm font-bold tabular-nums">
                3
              </span>
              <h3 className="text-lg font-semibold text-[var(--text-main)]">Adapt &amp; close gaps</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Review personalized next-step recommendations on your dashboard and approve AI-suggested refresher topics whenever you hit a roadblock.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Final Call to Action */}
      <section className="py-16 sm:py-20 bg-[var(--bg-page)]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text-main)]">
            Ready to organize what you learn next?
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-muted)] max-w-xl mx-auto">
            Create your free Masar account and build your first structured learning journey in under a minute.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-semibold text-sm shadow-sm active:scale-[0.98] transition-all"
              >
                Go to your dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-semibold text-sm shadow-sm active:scale-[0.98] transition-all"
                >
                  Create free account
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
        </div>
      </section>
    </div>
  );
}
