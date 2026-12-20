'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Layers,
  Pencil,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ActionProposal } from '@/types/action';
import {
  extractAffectedTargets,
  formatProposalToolLabel,
  getProposalOutcomeSummary,
  parseJourneyPlan,
} from '@/lib/proposalPresentation';
import {
  Badge,
  type BadgeVariant,
  Button,
  Card,
  InlineAlert,
  LinkButton,
} from '@/components/ui';

interface ActionProposalCardProps {
  proposal: ActionProposal;
  onApprove: (proposalId: number) => Promise<void>;
  onReject: (proposalId: number) => Promise<void>;
  onRequestEdit?: (suggestion: string) => void;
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

export const ActionProposalCard: React.FC<ActionProposalCardProps> = ({
  proposal,
  onApprove,
  onReject,
  onRequestEdit,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  // Keep detailed phase topic lists collapsed by default for scannability
  const [expandedSections, setExpandedSections] = useState<Record<number, boolean>>({});

  const toggleSection = (idx: number) => {
    setExpandedSections((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const handleApprove = async () => {
    if (isProcessing) return;
    try {
      setIsProcessing(true);
      await onApprove(proposal.id);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async () => {
    if (isProcessing) return;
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
  const affectedTargets = extractAffectedTargets(proposal.actions);
  const outcomeSummary = getProposalOutcomeSummary(proposal);
  const hasProfileActions = proposal.actions.some((a) => PROFILE_TOOLS.has(a.tool));
  const hasJourneyMutations = proposal.actions.some((a) => JOURNEY_MUTATION_TOOLS.has(a.tool));

  const statusBadge: { label: string; variant: BadgeVariant } = isProcessing
    ? { label: 'Applying changes...', variant: 'info' }
    : proposal.status === 'pending'
      ? { label: 'Approval required', variant: 'warning' }
      : proposal.status === 'executed'
        ? outcomeSummary.isPartial
          ? { label: 'Partially applied', variant: 'warning' }
          : { label: 'Applied', variant: 'success' }
        : proposal.status === 'failed'
          ? { label: 'Execution failed', variant: 'danger' }
          : proposal.status === 'rejected'
            ? { label: 'Declined', variant: 'neutral' }
            : { label: proposal.status, variant: 'neutral' };

  const primaryActionLabel =
    proposal.actions.length > 0
      ? formatProposalToolLabel(proposal.actions[0].tool)
      : 'Proposed update';

  const firstFailure = proposal.results.find((r) => r.status === 'failure' && r.error);

  return (
    <Card variant="default" padding="none" className="w-full my-3 overflow-hidden">
      {/* Compact Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-[14px] font-semibold text-[var(--text-main)] truncate">
              {proposal.title}
            </h4>
          </div>
          <p className="text-[12px] text-[var(--text-muted)]">
            {primaryActionLabel} · {proposal.actions.length}{' '}
            {proposal.actions.length === 1 ? 'change' : 'changes'}
          </p>
        </div>

        <Badge variant={statusBadge.variant} dot>
          {statusBadge.label}
        </Badge>
      </div>

      {/* Destructive Warning */}
      {proposal.has_destructive_actions && (
        <div className="px-4 sm:px-5 py-2.5 bg-[var(--status-warning-bg)] border-b border-[var(--status-warning-border)] text-[var(--status-warning-text)] text-[12px] flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <span>
            This proposal modifies or deletes existing workspace items. Review the affected records before approving.
          </span>
        </div>
      )}

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-4">
        {proposal.status === 'failed' && firstFailure?.error && (
          <InlineAlert
            variant="error"
            title="Execution error"
            message={firstFailure.error}
          />
        )}

        {journeyPlan ? (
          <div className="space-y-3.5">
            {/* Roadmap Summary Block */}
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-page)]/60 p-3.5 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <span className="text-[11px] font-medium text-[var(--brand-text)]">
                    Proposed Learning Roadmap
                  </span>
                  <h3 className="text-[15px] font-semibold text-[var(--text-main)] leading-snug">
                    {journeyPlan.journeyTitle}
                  </h3>
                </div>
                {journeyPlan.duration && (
                  <Badge variant="neutral">
                    <Clock className="w-3 h-3 mr-1" aria-hidden="true" />
                    {journeyPlan.duration}
                  </Badge>
                )}
              </div>

              {journeyPlan.journeyDescription && (
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                  {journeyPlan.journeyDescription}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)] tabular-nums">
                {journeyPlan.sections.length > 0 ? (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <strong className="font-semibold text-[var(--text-main)]">
                        {journeyPlan.sections.length}
                      </strong>{' '}
                      {journeyPlan.sections.length === 1 ? 'phase' : 'phases'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <strong className="font-semibold text-[var(--text-main)]">
                        {journeyPlan.totalTopics}
                      </strong>{' '}
                      {journeyPlan.totalTopics === 1 ? 'topic' : 'topics'}
                    </span>
                    {journeyPlan.totalNotes > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          <strong className="font-semibold text-[var(--text-main)]">
                            {journeyPlan.totalNotes}
                          </strong>{' '}
                          {journeyPlan.totalNotes === 1 ? 'note' : 'notes'}
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <span>Full structured roadmap will be generated once approved.</span>
                )}
              </div>
            </div>

            {/* Expandable Phase Rows (collapsed by default) */}
            {journeyPlan.sections.length > 0 && (
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                {journeyPlan.sections.map((section, sIdx) => {
                  const isExpanded = Boolean(expandedSections[sIdx]);
                  return (
                    <div key={sIdx} className="bg-[var(--bg-surface)]">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleSection(sIdx)}
                        className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-subtle)]/40 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-[var(--brand-soft)] text-[var(--brand-text)] text-[11px] font-mono font-semibold flex items-center justify-center shrink-0">
                            {sIdx + 1}
                          </span>
                          <span className="text-[13px] font-medium text-[var(--text-main)] truncate">
                            {section.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-[12px] text-[var(--text-muted)]">
                          <span className="tabular-nums">
                            {section.topics.length}{' '}
                            {section.topics.length === 1 ? 'topic' : 'topics'}
                          </span>
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </div>
                      </button>

                      {isExpanded && section.topics.length > 0 && (
                        <ul className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/40 space-y-1.5 text-[12px]">
                          {section.topics.map((topic, tIdx) => (
                            <li key={tIdx} className="space-y-1">
                              <div className="flex items-start gap-2 text-[var(--text-main)]">
                                <span className="font-mono text-[var(--text-muted)] shrink-0">
                                  {tIdx + 1}.
                                </span>
                                <span>{topic.title}</span>
                              </div>
                              {topic.notes.map((note, nIdx) => (
                                <p
                                  key={nIdx}
                                  className="pl-5 text-[11px] text-[var(--text-muted)]"
                                >
                                  {note}
                                </p>
                              ))}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Human-Readable Non-Roadmap Change List */
          <div className="space-y-3">
            {affectedTargets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[12px] text-[var(--text-muted)] mr-1">Affects:</span>
                {affectedTargets.map((target) => (
                  <Badge key={target} variant="neutral">
                    {target}
                  </Badge>
                ))}
              </div>
            )}

            <ul className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {proposal.actions.map((act, idx) => {
                const result = proposal.results.find((r) => r.action_index === idx);
                const label = formatProposalToolLabel(act.tool);
                const summaryName =
                  typeof act.parameters?.title === 'string'
                    ? act.parameters.title
                    : typeof act.parameters?.name === 'string'
                      ? act.parameters.name
                      : null;
                const detailDesc =
                  act.description ||
                  (typeof act.parameters?.description === 'string'
                    ? act.parameters.description
                    : null);

                return (
                  <li
                    key={idx}
                    className="px-3.5 py-2.5 bg-[var(--bg-surface)] flex items-start justify-between gap-3 text-[13px]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[var(--text-main)]">{label}</span>
                        {summaryName && (
                          <span className="text-[var(--brand-text)] font-medium">
                            {summaryName}
                          </span>
                        )}
                        {act.is_destructive && (
                          <Badge variant="danger">Destructive</Badge>
                        )}
                      </div>
                      {detailDesc && (
                        <p className="text-[12px] text-[var(--text-muted)] line-clamp-2">
                          {detailDesc}
                        </p>
                      )}
                      {result && result.status === 'failure' && result.error && (
                        <p className="text-[12px] text-[var(--status-danger-text)]">
                          {result.error}
                        </p>
                      )}
                    </div>

                    {result && (
                      <Badge
                        variant={result.status === 'success' ? 'success' : 'danger'}
                        className="shrink-0"
                      >
                        {result.status === 'success' ? 'Applied' : 'Failed'}
                      </Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Optional Technical Details Disclosure */}
        <div className="pt-1">
          <button
            type="button"
            aria-expanded={showTechnicalDetails}
            onClick={() => setShowTechnicalDetails((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{showTechnicalDetails ? 'Hide technical details' : 'Technical details'}</span>
          </button>

          {showTechnicalDetails && (
            <pre className="mt-2 p-3 rounded-[var(--radius-md)] bg-[#0F1219] border border-[var(--border-subtle)] font-mono text-[11px] text-slate-200 overflow-x-auto max-h-48">
              {JSON.stringify(proposal.actions, null, 2)}
            </pre>
          )}
        </div>
      </div>

      {/* Footer Controls */}
      <div className="px-4 sm:px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 flex flex-wrap items-center justify-between gap-3">
        {proposal.status === 'pending' || proposal.status === 'failed' ? (
          <>
            <p className="text-[12px] text-[var(--text-muted)] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {proposal.status === 'failed'
                  ? 'Execution failed. Retry or refine the plan with AI Mentor.'
                  : 'No changes are saved until you explicitly approve.'}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2 ml-auto">
              {proposal.status === 'pending' && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={handleReject}
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reject</span>
                </Button>
              )}
              {onRequestEdit && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isProcessing}
                  onClick={handleEditRequest}
                >
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Refine</span>
                </Button>
              )}
              <Button
                variant="primary"
                size="sm"
                isLoading={isProcessing}
                disabled={isProcessing}
                onClick={handleApprove}
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2.2} aria-hidden="true" />
                <span>
                  {proposal.status === 'failed'
                    ? journeyPlan
                      ? 'Retry & Create Roadmap'
                      : 'Retry Changes'
                    : journeyPlan
                      ? 'Approve & Create Roadmap'
                      : 'Approve & Apply'}
                </span>
              </Button>
            </div>
          </>
        ) : proposal.status === 'executed' ? (
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <span
              className={`text-[12px] font-medium flex items-center gap-1.5 ${
                outcomeSummary.isPartial
                  ? 'text-[var(--status-warning-text)]'
                  : 'text-[var(--status-success-text)]'
              }`}
            >
              <Check className="w-4 h-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span>
                {outcomeSummary.isPartial
                  ? `Partially applied (${outcomeSummary.succeededCount} succeeded, ${outcomeSummary.failedCount} failed).`
                  : 'Changes applied to your Masar workspace.'}
              </span>
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {hasProfileActions && (
                <LinkButton href="/profile" variant="secondary" size="sm">
                  <span>View Knowledge Profile</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </LinkButton>
              )}
              {journeyPlan?.createdJourneyId ? (
                <LinkButton
                  href={`/journeys/${journeyPlan.createdJourneyId}`}
                  variant="primary"
                  size="sm"
                >
                  <span>Open Journey</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </LinkButton>
              ) : (
                hasJourneyMutations && (
                  <LinkButton href="/journeys" variant="secondary" size="sm">
                    <span>Open Journeys</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </LinkButton>
                )
              )}
            </div>
          </div>
        ) : (
          <p className="text-[12px] text-[var(--text-muted)]">
            {proposal.status === 'rejected'
              ? 'Declined by user — no workspace changes were made.'
              : `Status: ${proposal.status}`}
          </p>
        )}
      </div>
    </Card>
  );
};
