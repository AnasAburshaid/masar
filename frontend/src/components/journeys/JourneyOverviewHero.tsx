'use client';

import React from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FolderGit2,
  Layers,
  Pencil,
  Target,
} from 'lucide-react';
import type { FullJourney } from '@/types/journey';
import {
  getChecklistCompletionPercentage,
  getTopicCompletionPercentage,
  type ProjectHighlight,
} from '@/lib/journeyOverviewHelpers';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LinkButton,
  ProgressBar,
} from '@/components/ui';

interface JourneySummaryCardProps {
  journey: FullJourney;
}

export function JourneySummaryCard({ journey }: JourneySummaryCardProps) {
  const { progress, sections } = journey;
  const pct = getTopicCompletionPercentage(progress);
  const checklistPct = getChecklistCompletionPercentage(progress);
  const checklistTotal = progress.total_subitems ?? 0;
  const checklistCompleted = progress.completed_subitems ?? 0;
  const isComplete = progress.is_complete || (progress.total_topics > 0 && pct >= 100);
  const isInProgress = !isComplete && (progress.completed_topics > 0 || checklistCompleted > 0);

  const totalModules = sections.reduce((sum, s) => sum + s.modules_count, 0);
  const totalProjects = sections.reduce((sum, s) => sum + s.projects_count, 0);

  return (
    <Card variant="default" padding="md" className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Badge
            variant={isComplete ? 'success' : isInProgress ? 'brand' : 'neutral'}
            dot
          >
            {isComplete ? 'Completed' : isInProgress ? 'Active' : 'Not started'}
          </Badge>

          {journey.estimated_duration && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{journey.estimated_duration}</span>
            </span>
          )}

          {journey.weekly_study_schedule && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
              <Calendar className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{journey.weekly_study_schedule}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-muted)] tabular-nums">
          <span>
            <strong className="font-semibold text-[var(--text-main)]">{sections.length}</strong>{' '}
            {sections.length === 1 ? 'phase' : 'phases'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--text-main)]">{totalModules}</strong>{' '}
            {totalModules === 1 ? 'module' : 'modules'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--text-main)]">{totalProjects}</strong>{' '}
            {totalProjects === 1 ? 'project' : 'projects'}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px] tabular-nums">
          <span className="text-[var(--text-muted)]">
            <strong className="font-semibold text-[var(--text-main)]">
              {progress.completed_topics}/{progress.total_topics}
            </strong>{' '}
            {progress.total_topics === 1 ? 'topic' : 'topics'} completed
          </span>
          <span className="font-mono font-semibold text-[var(--text-main)]">{pct}%</span>
        </div>

        <ProgressBar
          value={pct}
          tone={isComplete ? 'success' : isInProgress ? 'brand' : 'neutral'}
          size="md"
          label="Journey topic completion"
        />

        {checklistPct !== null && (
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            Checklist progress: {checklistCompleted}/{checklistTotal} sub-items ({checklistPct}%)
          </p>
        )}
      </div>
    </Card>
  );
}

interface JourneyOverviewTabProps {
  journey: FullJourney;
  onEditJourney: () => void;
}

export function JourneyOverviewTab({ journey, onEditJourney }: JourneyOverviewTabProps) {
  const hasGoals = (journey.goals?.length ?? 0) > 0;
  const hasOutcomes = (journey.expected_outcomes?.length ?? 0) > 0;
  const hasSkills = (journey.target_skills?.length ?? 0) > 0;
  const hasAnyBrief =
    hasGoals ||
    hasOutcomes ||
    hasSkills ||
    Boolean(journey.estimated_duration) ||
    Boolean(journey.weekly_study_schedule);

  const totalModules = journey.sections.reduce((sum, s) => sum + s.modules_count, 0);
  const totalProjects = journey.sections.reduce((sum, s) => sum + s.projects_count, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-[var(--text-muted)]">
          Roadmap scope, expected outcomes, and target skills for this journey.
        </p>
        <Button variant="secondary" size="sm" onClick={onEditJourney}>
          <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Edit overview</span>
        </Button>
      </div>

      {!hasAnyBrief ? (
        <EmptyState
          icon={<Target className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No overview brief added yet"
          description="Add learning goals, expected outcomes, target skills, or a weekly schedule to track what success looks like for this journey."
          actions={
            <Button variant="primary" size="sm" onClick={onEditJourney}>
              Add journey details
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card variant="default" padding="md" className="space-y-3">
            <h2 className="text-[14px] font-semibold text-[var(--text-main)] flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--brand-text)]" strokeWidth={1.75} aria-hidden="true" />
              <span>Learning Goals</span>
            </h2>
            {hasGoals ? (
              <ul className="space-y-2 text-[13px] text-[var(--text-muted)]">
                {journey.goals!.map((goal, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                    <span
                      aria-hidden="true"
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--brand-highlight)] shrink-0"
                    />
                    <span className="text-[var(--text-main)]">{goal}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-[var(--text-muted)]">No learning goals specified yet.</p>
            )}
          </Card>

          <Card variant="default" padding="md" className="space-y-3">
            <h2 className="text-[14px] font-semibold text-[var(--text-main)] flex items-center gap-2">
              <CheckCircle2
                className="w-4 h-4 text-[var(--status-success-text)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Expected Outcomes</span>
            </h2>
            {hasOutcomes ? (
              <ul className="space-y-2 text-[13px] text-[var(--text-muted)]">
                {journey.expected_outcomes!.map((outcome, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                    <span
                      aria-hidden="true"
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--status-success-dot)] shrink-0"
                    />
                    <span className="text-[var(--text-main)]">{outcome}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-[var(--text-muted)]">
                No expected outcomes specified yet.
              </p>
            )}
          </Card>

          <Card variant="default" padding="md" className="space-y-3">
            <h2 className="text-[14px] font-semibold text-[var(--text-main)] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
              <span>Schedule &amp; Scope</span>
            </h2>
            <dl className="grid grid-cols-2 gap-3 text-[13px]">
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">Estimated duration</dt>
                <dd className="font-medium text-[var(--text-main)] mt-0.5">
                  {journey.estimated_duration?.trim() || 'Flexible'}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">Weekly cadence</dt>
                <dd className="font-medium text-[var(--text-main)] mt-0.5">
                  {journey.weekly_study_schedule?.trim() || 'Self-paced'}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">Structure</dt>
                <dd className="font-medium text-[var(--text-main)] mt-0.5 tabular-nums">
                  {journey.sections.length} phases · {totalModules} modules
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">Hands-on projects</dt>
                <dd className="font-medium text-[var(--text-main)] mt-0.5 tabular-nums">
                  {totalProjects} {totalProjects === 1 ? 'project' : 'projects'}
                </dd>
              </div>
            </dl>
          </Card>

          <Card variant="default" padding="md" className="space-y-3">
            <h2 className="text-[14px] font-semibold text-[var(--text-main)]">
              Target Skills &amp; Technologies
            </h2>
            {hasSkills ? (
              <div className="flex flex-wrap gap-1.5">
                {journey.target_skills!.map((skill) => (
                  <Badge key={skill} variant="neutral">
                    {skill}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-[var(--text-muted)]">
                No target technologies listed yet.
              </p>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

interface JourneyProjectsTabProps {
  journeyId: number;
  projectHighlights: ProjectHighlight[];
  onAddPhaseOrSwitchToPath: () => void;
}

export function JourneyProjectsTab({
  journeyId,
  projectHighlights,
  onAddPhaseOrSwitchToPath,
}: JourneyProjectsTabProps) {
  if (projectHighlights.length === 0) {
    return (
      <EmptyState
        icon={<FolderGit2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
        title="No practical projects yet"
        description="Practical projects live inside learning phases alongside modules and topics. Open a phase or add a learning item with type Project."
        actions={
          <Button variant="secondary" size="sm" onClick={onAddPhaseOrSwitchToPath}>
            Browse Learning Path
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {projectHighlights.map((proj) => (
        <Card
          key={proj.topicId}
          variant="default"
          padding="md"
          className="flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Badge variant={proj.isComplete ? 'success' : 'warning'} dot>
                {proj.isComplete ? 'Completed' : 'In progress'}
              </Badge>
              <span className="text-[12px] text-[var(--text-muted)] truncate">
                {proj.sectionTitle}
              </span>
            </div>

            <div className="space-y-1">
              <h3 className="text-[15px] font-semibold text-[var(--text-main)] leading-snug">
                {proj.title}
              </h3>
              {proj.description && (
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-2">
                  {proj.description}
                </p>
              )}
            </div>

            {proj.technologies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {proj.technologies.slice(0, 4).map((tech) => (
                  <Badge key={tech} variant="neutral">
                    {tech}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)] tabular-nums">
                <span>
                  {proj.requirementsTotal > 0
                    ? `${proj.requirementsCompleted}/${proj.requirementsTotal} checklist items`
                    : proj.deliverablesCount > 0
                      ? `${proj.deliverablesCount} deliverables`
                      : 'Project milestone'}
                </span>
                <span className="font-mono font-medium text-[var(--text-main)]">
                  {proj.percentage}%
                </span>
              </div>
              <ProgressBar
                value={proj.percentage}
                tone={proj.isComplete ? 'success' : 'warning'}
                size="sm"
                label={`${proj.title} progress`}
              />
            </div>

            <div className="pt-2.5 border-t border-[var(--border-subtle)] flex justify-end">
              <LinkButton
                href={`/journeys/${journeyId}/phases/${proj.sectionId}?itemId=${proj.topicId}`}
                variant="secondary"
                size="sm"
              >
                <span>Open project</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              </LinkButton>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
