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
