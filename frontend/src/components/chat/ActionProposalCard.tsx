'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ActionProposal, ProposedAction } from '@/types/action';

interface ActionProposalCardProps {
  proposal: ActionProposal;
  onApprove: (proposalId: number) => Promise<void>;
  onReject: (proposalId: number) => Promise<void>;
  onRequestEdit?: (suggestion: string) => void;
}

interface ParsedSection {
  title: string;
  actionIndex: number;
  topics: ParsedTopic[];
}

interface ParsedTopic {
  title: string;
  actionIndex: number;
  notes: string[];
}

interface ParsedJourneyProposal {
  journeyTitle: string;
  journeyDescription: string;
  sections: ParsedSection[];
  totalTopics: number;
  totalNotes: number;
  createdJourneyId?: number;
}

function parseJourneyPlan(actions: ProposedAction[], proposal: ActionProposal): ParsedJourneyProposal | null {
  const journeyAction = actions.find(
    (a) => a.tool === 'create_journey' || a.tool === 'generate_journey_from_document'
  );
  if (!journeyAction) return null;

  const isDocGeneration = journeyAction.tool === 'generate_journey_from_document';
  const docId = journeyAction.parameters.document_id;
  const extraInstr =
    typeof journeyAction.parameters.extra_instructions === 'string'
      ? journeyAction.parameters.extra_instructions.trim()
      : '';
  const journeyTitle =
    (journeyAction.parameters.title as string) ||
    proposal.title ||
    'New Learning Journey';
  const journeyDescription = isDocGeneration
    ? extraInstr ||
      `Generate complete structured roadmap preserving all phases, modules, objectives, projects, and schedules from uploaded document${docId ? ` #${String(docId)}` : ''}.`
    : (journeyAction.parameters.description as string) || '';

  const sections: ParsedSection[] = [];
  let currentSection: ParsedSection | null = null;
  let currentTopic: ParsedTopic | null = null;
  let totalTopics = 0;
  let totalNotes = 0;

  // 1. Parse nested sections (supports preview_sections on document generation & sections on create_journey)
  const nestedSections = Array.isArray(journeyAction.parameters.preview_sections)
    ? journeyAction.parameters.preview_sections
    : journeyAction.parameters.sections;
  if (Array.isArray(nestedSections)) {
    nestedSections.forEach((rawSec, sIdx) => {
      if (!rawSec || typeof rawSec !== 'object') return;
      const secObj = rawSec as Record<string, unknown>;
      const parsedSec: ParsedSection = {
        title: (typeof secObj.title === 'string' && secObj.title) || `Section ${sIdx + 1}`,
        actionIndex: 0,
        topics: [],
      };
      const rawTopics = secObj.topics;
      if (Array.isArray(rawTopics)) {
        rawTopics.forEach((rawTop) => {
          if (typeof rawTop === 'string' && rawTop.trim()) {
            totalTopics++;
            parsedSec.topics.push({
              title: rawTop.trim(),
              actionIndex: 0,
              notes: [],
            });
          } else if (rawTop && typeof rawTop === 'object') {
            const topObj = rawTop as Record<string, unknown>;
            const topTitle = typeof topObj.title === 'string' ? topObj.title.trim() : '';
            if (!topTitle) return;
            totalTopics++;
            const notes: string[] = [];
            if (typeof topObj.note === 'string' && topObj.note.trim()) {
              notes.push(topObj.note.trim());
              totalNotes++;
            }
            if (Array.isArray(topObj.notes)) {
              topObj.notes.forEach((n) => {
                if (typeof n === 'string' && n.trim()) {
                  notes.push(n.trim());
                  totalNotes++;
                }
              });
            }
            parsedSec.topics.push({
              title: topTitle,
              actionIndex: 0,
              notes,
            });
          }
        });
      }
      sections.push(parsedSec);
    });
  }

  // 2. Also parse chained create_section / create_topic / create_note actions
  actions.forEach((act, idx) => {
    if (act.tool === 'create_section') {
      currentSection = {
        title: (act.parameters.title as string) || `Section ${sections.length + 1}`,
        actionIndex: idx,
        topics: [],
      };
      sections.push(currentSection);
      currentTopic = null;
    } else if (act.tool === 'create_topic') {
      totalTopics++;
      currentTopic = {
        title: (act.parameters.title as string) || 'Untitled Topic',
        actionIndex: idx,
        notes: [],
      };
      if (currentSection) {
        currentSection.topics.push(currentTopic);
      } else {
        const defaultSec: ParsedSection = {
          title: 'Core Curriculum',
          actionIndex: idx,
          topics: [currentTopic],
        };
        sections.push(defaultSec);
        currentSection = defaultSec;
      }
    } else if (act.tool === 'create_note') {
      totalNotes++;
      const noteContent = (act.parameters.content as string) || '';
      if (currentTopic) {
        currentTopic.notes.push(noteContent);
      }
    }
  });

  // 3. Extract created journey ID & generated sections if executed via generate_journey_from_document
  let createdJourneyId: number | undefined;
  if (proposal.status === 'executed' && proposal.results.length > 0) {
    const journeyResult = proposal.results.find(
      (r) =>
        (r.tool === 'create_journey' || r.tool === 'generate_journey_from_document') &&
        r.status === 'success'
    );
    const data = journeyResult?.data as Record<string, unknown> | undefined;
    if (data) {
      const nestedJourney = data.journey as Record<string, unknown> | undefined;
      if (nestedJourney && typeof nestedJourney.id === 'number') {
        createdJourneyId = nestedJourney.id;
      } else if (typeof data.id === 'number') {
        createdJourneyId = data.id;
      }

      if (sections.length === 0 && Array.isArray(data.sections)) {
        (data.sections as Array<Record<string, unknown>>).forEach((rawSec, sIdx) => {
          const parsedSec: ParsedSection = {
            title: (typeof rawSec.title === 'string' && rawSec.title) || `Phase ${sIdx + 1}`,
            actionIndex: 0,
            topics: [],
          };
          if (Array.isArray(rawSec.topics)) {
            (rawSec.topics as Array<Record<string, unknown>>).forEach((rawTop) => {
              const tTitle = typeof rawTop.title === 'string' ? rawTop.title.trim() : '';
              if (!tTitle) return;
              totalTopics++;
              parsedSec.topics.push({
                title: tTitle,
                actionIndex: 0,
                notes: [],
              });
            });
          }
          sections.push(parsedSec);
        });
      }
    }
  }

  return {
    journeyTitle,
    journeyDescription,
    sections,
    totalTopics,
    totalNotes,
    createdJourneyId,
  };
}

const PROFILE_TOOLS = new Set([
  'get_profile',
  'add_profile_item',
  'update_profile_item',
  'confirm_profile_item',
  'delete_profile_item',
  'update_profile_bio',
  'extract_profile_from_document',
]);

const JOURNEY_MUTATION_TOOLS = new Set([
  'create_journey',
  'generate_journey_from_document',
  'update_journey',
  'delete_journey',
  'create_section',
  'update_section',
  'delete_section',
  'create_topic',
  'update_topic',
  'complete_topic',
  'pending_topic',
  'delete_topic',
  'create_note',
  'update_note',
  'delete_note',
]);

interface ActionParamDetails {
  badges: Array<{ label: string; value: string }>;
  longFields: Array<{ label: string; value: string }>;
  listFields: Array<{ label: string; items: string[] }>;
}

function formatActionParamDetails(params: Record<string, unknown>): ActionParamDetails {
  const shortKeys: Array<[string, string]> = [
    ['name', 'Name'],
    ['title', 'Title'],
    ['category', 'Category'],
    ['level', 'Level'],
    ['duration', 'Duration'],
    ['item_id', 'Profile Item ID'],
    ['journey_id', 'Journey ID'],
    ['section_id', 'Section ID'],
    ['topic_id', 'Topic ID'],
    ['note_id', 'Note ID'],
    ['document_id', 'Document ID'],
    ['is_confirmed', 'Confirmed'],
  ];
  const badges: Array<{ label: string; value: string }> = [];
  for (const [key, label] of shortKeys) {
    const value = params[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      badges.push({ label, value: String(value).trim() });
    }
  }

  const longKeys: Array<[string, string]> = [
    ['description', 'Description'],
    ['bio', 'Profile Bio'],
    ['content', 'Note Content'],
  ];
  const longFields: Array<{ label: string; value: string }> = [];
  for (const [key, label] of longKeys) {
    const value = params[key];
    if (typeof value === 'string' && value.trim()) {
      longFields.push({ label, value: value.trim() });
    }
  }

  const listFields: Array<{ label: string; items: string[] }> = [];
  if (Array.isArray(params.tools_used)) {
    const tools = params.tools_used.map((t) => String(t).trim()).filter(Boolean);
    if (tools.length > 0) {
      listFields.push({ label: 'Tools Used', items: tools });
    }
  } else if (typeof params.tools_used === 'string' && params.tools_used.trim()) {
    const tools = params.tools_used
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (tools.length > 0) {
      listFields.push({ label: 'Tools Used', items: tools });
    }
  }

  return { badges, longFields, listFields };
}

export const ActionProposalCard: React.FC<ActionProposalCardProps> = ({
  proposal,
  onApprove,
  onReject,
  onRequestEdit,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Record<number, boolean>>({ 0: true });

  const toggleSection = (idx: number) => {
    setExpandedSections((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const handleApprove = async () => {
    try {
      setIsProcessing(true);
      await onApprove(proposal.id);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async () => {
    try {
      setIsProcessing(true);
      await onReject(proposal.id);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEditRequest = () => {
    if (onRequestEdit) {
      onRequestEdit(`I would like to refine the "${proposal.title}" plan: `);
    }
  };

  const journeyPlan = parseJourneyPlan(proposal.actions, proposal);
  const hasProfileActions = proposal.actions.some((a) => PROFILE_TOOLS.has(a.tool));
  const hasJourneyMutations = proposal.actions.some((a) => JOURNEY_MUTATION_TOOLS.has(a.tool));

  const getStatusBadge = () => {
    switch (proposal.status) {
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            Pending Approval
          </span>
        );
      case 'executed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
            Executed Successfully
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
            Execution Failed
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30">
            Declined
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
            {proposal.status}
          </span>
        );
    }
  };

  return (
    <div className="w-full my-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-md overflow-hidden transition-all">
      {/* Header Bar */}
      <div className="px-5 py-4 bg-gradient-to-r from-slate-50 to-slate-100/60 dark:from-slate-900/90 dark:to-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 truncate">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div className="truncate">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {proposal.title}
            </h4>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              AI Action Proposal • {proposal.actions.length} operation{proposal.actions.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
        <div>{getStatusBadge()}</div>
      </div>

      {/* Destructive Warning Callout */}
      {proposal.has_destructive_actions && (
        <div className="px-5 py-2.5 bg-amber-500/10 border-b border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2.5">
          <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>
            <strong>Warning:</strong> This proposal includes destructive operations (e.g. deletion of existing roadmaps or topics). Please review carefully before approving.
          </span>
        </div>
      )}

      {/* Plan Preview Body */}
      <div className="p-5">
        {journeyPlan ? (
          /* Structured Learning Roadmap Tree View */
          <div className="space-y-4">
            {/* Journey Meta Card */}
            <div className="p-4 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Proposed Learning Journey
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {journeyPlan.journeyTitle}
                  </h3>
                  {journeyPlan.journeyDescription && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                      {journeyPlan.journeyDescription}
                    </p>
                  )}
                </div>
              </div>

              {/* Metrics Pill Bar */}
              <div className="flex flex-wrap items-center gap-3 mt-3 pt-3 border-t border-emerald-200/40 dark:border-emerald-800/40 text-[11px] text-slate-600 dark:text-slate-300">
                {journeyPlan.sections.length > 0 ? (
                  <>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      {journeyPlan.sections.length} Section{journeyPlan.sections.length !== 1 ? 's' : ''}
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      {journeyPlan.totalTopics} Topic{journeyPlan.totalTopics !== 1 ? 's' : ''}
                    </span>
                    {journeyPlan.totalNotes > 0 && (
                      <>
                        <span>•</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {journeyPlan.totalNotes} Exercise/Note{journeyPlan.totalNotes !== 1 ? 's' : ''}
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Full structured roadmap will be generated upon approval
                  </span>
                )}
              </div>
            </div>

            {/* Sections & Topics Accordion */}
            {journeyPlan.sections.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Curriculum Breakdown:
              </div>
              {journeyPlan.sections.map((section, sIdx) => {
                const isExpanded = Boolean(expandedSections[sIdx]);
                return (
                  <div
                    key={sIdx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection(sIdx)}
                      className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 h-5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center justify-center">
                          {sIdx + 1}
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {section.title}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          ({section.topics.length} topic{section.topics.length !== 1 ? 's' : ''})
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {isExpanded ? '▲' : '▼'}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-3.5 pt-1 space-y-2 border-t border-slate-200/60 dark:border-slate-800/60 bg-white dark:bg-slate-900">
                        {section.topics.map((topic, tIdx) => (
                          <div
                            key={tIdx}
                            className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/20 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {topic.title}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                Step {tIdx + 1}
                              </span>
                            </div>
                            {topic.notes.map((note, nIdx) => (
                              <div
                                key={nIdx}
                                className="mt-2 pl-3 py-1 border-l-2 border-teal-500 bg-teal-500/5 rounded-r text-[11px] text-slate-600 dark:text-slate-300"
                              >
                                <span className="font-semibold text-teal-600 dark:text-teal-400 mr-1">
                                  Task:
                                </span>
                                {note}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            )}
          </div>
        ) : (
          /* General Action Operations List (Updates, Deletes, Toggles) */
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Operations to Execute:
            </div>
            {proposal.actions.map((act, idx) => {
              const result = proposal.results.find((r) => r.action_index === idx);
              return (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs transition-colors ${
                    act.is_destructive
                      ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/30 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] font-mono text-slate-600 dark:text-slate-400">
                          {idx + 1}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                            act.is_destructive
                              ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300'
                              : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          {act.tool.replace(/_/g, ' ').toUpperCase()}
                        </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {act.description || act.tool}
                        </span>
                      </div>

                      {result && (
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            result.status === 'success'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {result.status === 'success' ? 'Done' : 'Failed'}
                        </span>
                      )}
                    </div>
                    {(() => {
                      const details = formatActionParamDetails(act.parameters ?? {});
                      const hasDetails =
                        details.badges.length > 0 ||
                        details.longFields.length > 0 ||
                        details.listFields.length > 0;
                      if (!hasDetails) return null;
                      return (
                        <div className="mt-2.5 pl-7 space-y-2">
                          {details.badges.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {details.badges.map((badge, bIdx) => (
                                <span
                                  key={bIdx}
                                  className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 text-[11px] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80"
                                >
                                  <span className="text-slate-500 dark:text-slate-400 mr-1">
                                    {badge.label}:
                                  </span>
                                  <span className="font-medium">{badge.value}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          {details.longFields.map((field, fIdx) => (
                            <div
                              key={fIdx}
                              className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[11px] leading-relaxed"
                            >
                              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                                {field.label}
                              </div>
                              <div className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                                {field.value}
                              </div>
                            </div>
                          ))}
                          {details.listFields.map((list, lIdx) => (
                            <div key={lIdx} className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mr-1">
                                {list.label}:
                              </span>
                              {list.items.map((item, iIdx) => (
                                <span
                                  key={iIdx}
                                  className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-medium"
                                >
                                  {item}
                                </span>
                              ))}
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                    {result && result.status === 'failure' && result.error && (
                      <p className="mt-2 pl-7 text-[11px] text-rose-600 dark:text-rose-400">
                        {result.error}
                      </p>
                    )}
                </div>
              );
            })}
          </div>
        )}

        {/* Technical Parameters Toggle */}
        <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            {proposal.actions.length} automated service step{proposal.actions.length !== 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
            className="text-[11px] text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            {showTechnicalDetails ? 'Hide technical schemas ▲' : 'View technical schemas ▼'}
          </button>
        </div>

        {showTechnicalDetails && (
          <div className="mt-2 p-3 rounded-xl bg-slate-900 border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-48">
            <pre>{JSON.stringify(proposal.actions, null, 2)}</pre>
          </div>
        )}
      </div>

      {/* Footer Controls */}
      <div className="px-5 py-3.5 bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        {proposal.status === 'pending' || proposal.status === 'failed' ? (
          <>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {proposal.status === 'failed'
                ? 'Execution failed previously. You can retry creating this roadmap or ask AI Mentor to refine it.'
                : 'Review carefully before execution. No changes are applied automatically.'}
            </p>
            <div className="flex items-center gap-2.5">
              {proposal.status === 'pending' && (
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleReject}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Reject Plan
                </button>
              )}
              {onRequestEdit && (
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleEditRequest}
                  className="px-3.5 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Refine with AI
                </button>
              )}
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleApprove}
                className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                {isProcessing ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span>Executing Plan...</span>
                  </>
                ) : (
                  <span>
                    {proposal.status === 'failed'
                      ? journeyPlan
                        ? 'Retry & Create Roadmap'
                        : 'Retry & Apply Changes'
                      : journeyPlan
                        ? 'Approve & Create Roadmap'
                        : 'Approve & Apply Changes'}
                  </span>
                )}
              </button>
            </div>
          </>
        ) : proposal.status === 'executed' ? (
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
              <span>All changes applied to your Masar workspace.</span>
            </span>
            <div className="flex items-center gap-2">
              {hasProfileActions && (
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors"
                >
                  <span>View Knowledge Profile</span>
                </Link>
              )}
              {journeyPlan?.createdJourneyId ? (
                <Link
                  href={`/journeys/${journeyPlan.createdJourneyId}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors"
                >
                  <span>Open Journey</span>
                </Link>
              ) : (
                hasJourneyMutations && (
                  <Link
                    href="/journeys"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs font-semibold transition-all"
                  >
                    <span>Open Journeys →</span>
                  </Link>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="w-full text-right text-xs text-slate-400">
            Status: <span className="font-semibold capitalize">{proposal.status}</span>
          </div>
        )}
      </div>
    </div>
  );
};
