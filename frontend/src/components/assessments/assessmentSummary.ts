import type {
  AssessmentAttemptResult,
  AttemptQuestionResult,
} from '@/types/assessment';

export interface ConceptPerformanceItem {
  concept: string;
  total: number;
  correct: number;
  incorrect: number;
  accuracyPercentage: number;
  mastered: boolean;
}

export interface PerformanceSummaryData {
  correctCount: number;
  incorrectCount: number;
  percentageRounded: number;
  statusLabel: string;
  summaryMessage: string;
}

/**
 * Group backend-graded question results by tested concept to highlight mastery vs gaps.
 */
export function summarizeConceptPerformance(
  results: AttemptQuestionResult[]
): ConceptPerformanceItem[] {
  const byConcept = new Map<
    string,
    { concept: string; total: number; correct: number }
  >();

  for (const item of results) {
    const rawName = item.tested_concept.trim() || 'Core Concept';
    const key = rawName.toLowerCase();
    const existing = byConcept.get(key);
    if (existing) {
      existing.total += 1;
      if (item.is_correct) {
        existing.correct += 1;
      }
    } else {
      byConcept.set(key, {
        concept: rawName,
        total: 1,
        correct: item.is_correct ? 1 : 0,
      });
    }
  }

  return Array.from(byConcept.values())
    .map((entry) => {
      const incorrect = entry.total - entry.correct;
      return {
        concept: entry.concept,
        total: entry.total,
        correct: entry.correct,
        incorrect,
        accuracyPercentage: Math.round((entry.correct / entry.total) * 100),
        mastered: incorrect === 0,
      };
    })
    .sort((a, b) => {
      if (a.mastered !== b.mastered) {
        return a.mastered ? 1 : -1;
      }
      return a.concept.localeCompare(b.concept);
    });
}

/**
 * Build a concise performance summary strictly from backend attempt scoring fields.
 */
export function formatPerformanceSummary(
  attempt: AssessmentAttemptResult
): PerformanceSummaryData {
  const correctCount = attempt.score;
  const incorrectCount = Math.max(0, attempt.total_questions - attempt.score);
  const percentageRounded = Math.round(attempt.percentage);

  if (attempt.passed) {
    return {
      correctCount,
      incorrectCount,
      percentageRounded,
      statusLabel: 'Passed',
      summaryMessage:
        incorrectCount === 0
          ? 'Perfect score across every tested concept in this assessment.'
          : `Strong performance with ${correctCount} of ${attempt.total_questions} correct. Review the missed ${incorrectCount === 1 ? 'question' : 'questions'} below to close remaining gaps.`,
    };
  }

  return {
    correctCount,
    incorrectCount,
    percentageRounded,
    statusLabel: 'Needs Review',
    summaryMessage: `You answered ${correctCount} of ${attempt.total_questions} correctly (${percentageRounded}%). Review the explanations and highlighted correct answers below, then retake when ready.`,
  };
}
