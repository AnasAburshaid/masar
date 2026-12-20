export type AssessmentDifficulty = 'easy' | 'medium' | 'hard';

export interface AssessmentGeneratePayload {
  question_count: number;
  difficulty: AssessmentDifficulty;
}

export interface AssessmentQuestionPublic {
  id: number;
  order_index: number;
  prompt: string;
  options: string[];
  tested_concept: string;
  difficulty: string;
}

export interface Assessment {
  id: number;
  topic_id: number;
  user_id: number;
  title: string;
  total_questions: number;
  questions: AssessmentQuestionPublic[];
  created_at: string;
  updated_at: string;
}

export interface AssessmentAttemptSummary {
  id: number;
  assessment_id: number;
  user_id: number;
  score: number;
  total_questions: number;
  percentage: number;
  passed: boolean;
  status: 'in_progress' | 'completed' | string;
  created_at: string;
  submitted_at: string | null;
}

export interface AttemptAnswerInput {
  question_id: number;
  selected_option_index: number;
}

export interface AttemptSubmitPayload {
  answers: AttemptAnswerInput[];
}

export interface AttemptQuestionResult {
  question_id: number;
  order_index: number;
  prompt: string;
  options: string[];
  tested_concept: string;
  difficulty: string;
  selected_option_index: number;
  correct_option_index: number;
  is_correct: boolean;
  explanation: string;
}

export interface AssessmentAttemptResult extends AssessmentAttemptSummary {
  results: AttemptQuestionResult[];
}

export interface AssessmentLibraryItem {
  id: number;
  topic_id: number;
  topic_title: string;
  section_id: number;
  section_title: string;
  journey_id: number;
  journey_title: string;
  user_id: number;
  title: string;
  total_questions: number;
  completed_attempts_count: number;
  latest_attempt: AssessmentAttemptSummary | null;
  created_at: string;
  updated_at: string;
}

export interface AssessmentRecentAttemptItem {
  attempt: AssessmentAttemptSummary;
  assessment_id: number;
  assessment_title: string;
  topic_id: number;
  topic_title: string;
  section_title: string;
  journey_id: number;
  journey_title: string;
}

export interface AssessmentLibraryOverview {
  assessments: AssessmentLibraryItem[];
  recent_attempts: AssessmentRecentAttemptItem[];
}
