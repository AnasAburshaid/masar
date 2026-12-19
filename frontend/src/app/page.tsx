'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Compass,
  LayoutDashboard,
  Map as MapIcon,
  MessageSquare,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Badge, Button, LinkButton, ProgressBar } from '@/components/ui';

type PreviewView = 'curriculum' | 'mentor' | 'assessment';

interface DemoTopic {
  id: string;
  phase: string;
  title: string;
  duration: string;
  completed: boolean;
}

const INITIAL_TOPICS: DemoTopic[] = [
  {
    id: 't1',
    phase: 'Phase 1',
    title: 'Cache-aside and write-through patterns',
    duration: '35 min',
    completed: true,
  },
  {
    id: 't2',
    phase: 'Phase 1',
    title: 'Eviction policies and TTL jitter mitigation',
    duration: '40 min',
    completed: true,
  },
  {
    id: 't3',
    phase: 'Phase 2',
    title: 'Consistent hashing across Redis shards',
    duration: '50 min',
    completed: false,
  },
  {
    id: 't4',
    phase: 'Phase 2',
    title: 'Read-replica failover and replication lag',
    duration: '45 min',
    completed: false,
  },
];

export default function HomePage() {
  const { isAuthenticated } = useAuth();
  const [activeView, setActiveView] = useState<PreviewView>('curriculum');
  const [topics, setTopics] = useState<DemoTopic[]>(INITIAL_TOPICS);
  const [proposalState, setProposalState] = useState<'pending' | 'approved' | 'dismissed'>('pending');

  const completedCount = topics.filter((t) => t.completed).length;
  const pct = Math.round((completedCount / topics.length) * 100);

  const toggleTopic = (id: string) => {
    setTopics((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const navPreviewItems: ReadonlyArray<{
    id: PreviewView;
    label: string;
    Icon: typeof LayoutDashboard;
    group: 'workspace' | 'personal';
  }> = [
    { id: 'curriculum', label: 'Journeys', Icon: MapIcon, group: 'workspace' },
    { id: 'assessment', label: 'Assessments', Icon: ClipboardCheck, group: 'workspace' },
    { id: 'mentor', label: 'AI Mentor', Icon: MessageSquare, group: 'personal' },
  ];

  return (
    <div className="flex-1 flex flex-col bg-[var(--bg-page)]">
      {/* Compact Hero + Authentic Workspace Shell Preview */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 sm:pt-14 sm:pb-16 space-y-8">
        <div className="max-w-2xl space-y-4">
          <h1 className="text-[30px] sm:text-[36px] font-semibold tracking-[-0.03em] leading-[1.15] text-[var(--text-main)]">
            Structured learning roadmaps, revision, and AI mentorship in one workspace.
          </h1>
          <p className="text-[15px] sm:text-[16px] text-[var(--text-muted)] leading-[1.6]">
            Break technical goals into verifiable phases, practice recall on spaced intervals, and approve roadmap changes before anything is saved.
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            {isAuthenticated ? (
              <LinkButton href="/dashboard" variant="primary" size="lg">
                <span>Open workspace</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </LinkButton>
            ) : (
              <>
                <LinkButton href="/register" variant="primary" size="lg">
                  <span>Get started free</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </LinkButton>
                <LinkButton href="/login" variant="secondary" size="lg">
                  Sign in
                </LinkButton>
              </>
            )}
          </div>
        </div>

        {/* Authentic Redesigned Shell Preview (Synthetic Demo Data) */}
        <div
          aria-label="Interactive preview of Masar workspace"
          className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden grid grid-cols-1 md:grid-cols-[216px_1fr]"
        >
          {/* Mini Shell Sidebar */}
          <div className="border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1.5 py-0.5">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-[var(--radius-sm)] bg-[var(--brand-accent)] text-[var(--brand-on-accent)] flex items-center justify-center">
                    <Compass className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  </span>
                  <span className="text-[13px] font-semibold text-[var(--text-main)]">
                    Masar
                  </span>
                </div>
                <Badge variant="neutral">Sample</Badge>
              </div>

              <div role="tablist" aria-label="Workspace preview views" className="space-y-1">
                <div className="px-2 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                  Workspace
                </div>
                {navPreviewItems
                  .filter((i) => i.group === 'workspace')
                  .map(({ id, label, Icon }) => {
                    const active = activeView === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveView(id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[var(--radius-md)] text-[13px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--brand-soft)] text-[var(--brand-text)] font-medium'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            active ? 'text-[var(--brand-highlight)]' : ''
                          }`}
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </button>
                    );
                  })}

                <div className="px-2 pt-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                  Personal learning
                </div>
                {navPreviewItems
                  .filter((i) => i.group === 'personal')
                  .map(({ id, label, Icon }) => {
                    const active = activeView === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveView(id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[var(--radius-md)] text-[13px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--brand-soft)] text-[var(--brand-text)] font-medium'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            active ? 'text-[var(--brand-highlight)]' : ''
                          }`}
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="hidden md:flex items-center justify-between px-2 pt-2 border-t border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>learner@masar.dev</span>
              </span>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
          </div>

          {/* Preview Workspace Content Pane */}
          <div className="bg-[var(--bg-page)] p-5 sm:p-6 min-h-[296px] flex flex-col justify-between">
            {activeView === 'curriculum' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--text-main)]">
                      Distributed Backend Systems
                    </h2>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      Click any topic row to simulate completion tracking
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[13px] font-semibold tabular-nums text-[var(--brand-text)]">
                      {pct}% complete
                    </span>
                    <span className="block text-[12px] text-[var(--text-muted)] tabular-nums">
                      {completedCount} of {topics.length} topics
                    </span>
                  </div>
                </div>

                <ProgressBar value={pct} size="md" label="Sample journey completion" />

                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {topics.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => toggleTopic(topic.id)}
                      className="w-full text-left flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[var(--bg-subtle)]/60 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-4 h-4 rounded-[4px] flex items-center justify-center shrink-0 border transition-colors ${
                            topic.completed
                              ? 'bg-[var(--brand-accent)] border-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                          }`}
                        >
                          {topic.completed && <Check className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />}
                        </span>
                        <span
                          className={`text-[13px] truncate ${
                            topic.completed
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-main)] font-medium'
                          }`}
                        >
                          {topic.title}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0 text-[12px] font-mono text-[var(--text-muted)] tabular-nums">
                        <span className="hidden sm:inline">{topic.phase}</span>
                        <span>{topic.duration}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeView === 'assessment' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--text-main)]">
                      Topic Assessment: Eviction &amp; TTL Jitter
                    </h2>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      Concept diagnostics feed directly into due revision schedules
                    </p>
                  </div>
                  <Badge variant="success">Passed · 85%</Badge>
                </div>

                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-[13px]">
                    <span className="font-medium text-[var(--text-main)]">
                      LFU vs. LRU trade-offs
                    </span>
                    <span className="font-mono text-[12px] text-[var(--status-success-text)] tabular-nums">
                      100% (3/3)
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-[13px]">
                    <span className="font-medium text-[var(--text-main)]">
                      Cache stampede prevention with jitter
                    </span>
                    <span className="font-mono text-[12px] text-[var(--status-warning-text)] tabular-nums">
                      Gap · Scheduled for review
                    </span>
                  </div>
                </div>
              </div>
            )}

            {activeView === 'mentor' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--text-main)]">
                    Approval-gated roadmap proposal
                  </h2>
                  <p className="text-[13px] text-[var(--text-muted)] mt-1 leading-relaxed">
                    Based on your confirmed PostgreSQL and caching notes, AI Mentor recommends inserting a focused partitioning topic before Phase 2 failover labs.
                  </p>
                </div>

                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="brand">create_topic</Badge>
                      <span className="text-[13px] font-medium text-[var(--text-main)]">
                        Consistent Hashing &amp; Ring Partitioning
                      </span>
                    </div>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {proposalState === 'approved'
                        ? 'Applied to Distributed Backend Systems.'
                        : proposalState === 'dismissed'
                          ? 'Dismissed without modifying your roadmap.'
                          : 'Waiting for explicit approval before updating your journey.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setProposalState('approved')}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setProposalState('dismissed')}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] flex items-center justify-between text-[12px] text-[var(--text-muted)]">
              <span>Synthetic demonstration data</span>
              <span className="font-mono">232px shell · Light &amp; Dark</span>
            </div>
          </div>
        </div>
      </section>

      {/* Clean Divider-Structured Pillars */}
      <section className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-1.5">
            <h2 className="text-[16px] font-semibold text-[var(--text-main)]">
              Structured Roadmaps
            </h2>
            <p className="text-[14px] text-[var(--text-muted)] leading-relaxed">
              Organize any engineering track into journeys, phases, topics, and inline technical notes.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-[16px] font-semibold text-[var(--text-main)]">
              AI Mentor You Control
            </h2>
            <p className="text-[14px] text-[var(--text-muted)] leading-relaxed">
              Review every proposed journey, topic, or schedule update with one-click approval before saving.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-[16px] font-semibold text-[var(--text-main)]">
              Targeted Recall &amp; Profile
            </h2>
            <p className="text-[14px] text-[var(--text-muted)] leading-relaxed">
              Run topic assessments and spaced revision sessions grounded in your verified Knowledge Profile.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
