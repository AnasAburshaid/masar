import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPerformanceSummary,
  summarizeConceptPerformance,
} from './assessmentSummary';
import type { AssessmentAttemptResult } from '@/types/assessment';

test('summarizeConceptPerformance groups concepts and prioritizes gaps first', () => {
  const concepts = summarizeConceptPerformance([
    {
      question_id: 1,
      order_index: 0,
      prompt: 'Q1',
      options: ['A', 'B', 'C', 'D'],
      tested_concept: 'Indexing',
      difficulty: 'medium',
      selected_option_index: 0,
      correct_option_index: 0,
      is_correct: true,
      explanation: 'Exp 1',
    },
    {
      question_id: 2,
      order_index: 1,
      prompt: 'Q2',
      options: ['A', 'B', 'C', 'D'],
      tested_concept: 'Isolation Levels',
      difficulty: 'hard',
      selected_option_index: 1,
      correct_option_index: 2,
      is_correct: false,
      explanation: 'Exp 2',
    },
    {
      question_id: 3,
      order_index: 2,
      prompt: 'Q3',
      options: ['A', 'B', 'C', 'D'],
      tested_concept: 'indexing',
      difficulty: 'medium',
      selected_option_index: 0,
      correct_option_index: 0,
      is_correct: true,
      explanation: 'Exp 3',
    },
  ]);

  assert.equal(concepts.length, 2);
  assert.equal(concepts[0].concept, 'Isolation Levels');
  assert.equal(concepts[0].mastered, false);
  assert.equal(concepts[0].incorrect, 1);

  assert.equal(concepts[1].concept, 'Indexing');
  assert.equal(concepts[1].total, 2);
  assert.equal(concepts[1].correct, 2);
  assert.equal(concepts[1].mastered, true);
  assert.equal(concepts[1].accuracyPercentage, 100);
});

test('formatPerformanceSummary reflects backend score and pass threshold accurately', () => {
  const passedAttempt: AssessmentAttemptResult = {
    id: 10,
    assessment_id: 5,
    user_id: 1,
    score: 4,
    total_questions: 5,
    percentage: 80.0,
    passed: true,
    status: 'completed',
    created_at: '2026-12-12T10:00:00Z',
    submitted_at: '2026-12-12T10:02:00Z',
    results: [],
  };

  const passedSummary = formatPerformanceSummary(passedAttempt);
  assert.equal(passedSummary.correctCount, 4);
  assert.equal(passedSummary.incorrectCount, 1);
  assert.equal(passedSummary.percentageRounded, 80);
  assert.equal(passedSummary.statusLabel, 'Passed');

  const reviewSummary = formatPerformanceSummary({
    ...passedAttempt,
    score: 2,
    percentage: 40.0,
    passed: false,
  });
  assert.equal(reviewSummary.correctCount, 2);
  assert.equal(reviewSummary.incorrectCount, 3);
  assert.equal(reviewSummary.statusLabel, 'Needs Review');
});
