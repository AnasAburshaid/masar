import type { AssessmentAttemptResult, AssessmentDifficulty } from './assessment';

export type RevisionTargetType = 'topic' | 'section';

export type RevisionOutcome = 'again' | 'hard' | 'good' | 'easy';

export interface RevisionDueItem {
  schedule_id: number;
  journey_id: number;
  target_type: RevisionTargetType;
  target_id: number;
  target_title: string;
  section_title: string | null;
  journey_title: string;
  state: string;
  is_due: boolean;
  repetitions: number;
  lapses: number;
  last_reviewed_at: string | null;
  has_flashcards: boolean;
  has_quiz: boolean;
}

export interface Flashcard {
  id: number;
  schedule_id: number;
  topic_id: number | null;
  front: string;
  back: string;
  created_at: string;
}

export interface FlashcardGeneratePayload {
  flashcard_count?: number;
  regenerate?: boolean;
}

export interface RevisionQuizGeneratePayload {
  question_count?: number;
  difficulty?: AssessmentDifficulty;
  regenerate?: boolean;
}

export interface FlashcardRatingItem {
  flashcard_id: number;
  outcome: RevisionOutcome;
}

export interface SubmitFlashcardRatingsPayload {
  ratings: FlashcardRatingItem[];
}

export interface CompleteRevisionSessionPayload {
  outcome?: RevisionOutcome;
}

export interface RevisionSession {
  id: number;
  schedule_id: number;
  target_type: RevisionTargetType;
  target_id: number;
  status: 'in_progress' | 'completed' | string;
  flashcard_ratings: Record<number, RevisionOutcome>;
  assessment_attempt_id: number | null;
  final_outcome: RevisionOutcome | null;
  score_percentage: number | null;
  started_at: string;
  completed_at: string | null;
}

export interface RevisionSessionQuizResult {
  attempt_result: AssessmentAttemptResult;
  session: RevisionSession;
}

export interface ReviewRecord {
  id: number;
  schedule_id: number;
  outcome: RevisionOutcome;
  previous_state: string;
  new_state: string;
  score_percentage: number | null;
  assessment_attempt_id: number | null;
  reviewed_at: string;
}

export interface RevisionSessionCompletion {
  session: RevisionSession;
  review: ReviewRecord;
  schedule: RevisionDueItem;
}
