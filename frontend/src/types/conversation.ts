import { ActionProposal } from './action';

export type MessageRole = 'user' | 'assistant' | 'system';

export interface ConversationMessage {
  id: number;
  conversation_id: number;
  role: MessageRole;
  content: string;
  created_at: string;
}

export interface Conversation {
  id: number;
  user_id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail extends Conversation {
  messages: ConversationMessage[];
  proposals?: ActionProposal[];
}

export interface CreateConversationPayload {
  title?: string;
}

export interface UpdateConversationPayload {
  title: string;
}

export interface SendMessagePayload {
  content: string;
  document_id?: number | null;
}

export interface PlanningQuestionItem {
  id: string;
  question: string;
  options: string[];
  allows_other: boolean;
}

export interface PlanningQuestionnaire {
  title: string;
  description?: string;
  questions: PlanningQuestionItem[];
}

export interface SendMessageResponse {
  user_message: ConversationMessage;
  assistant_message: ConversationMessage;
  conversation_title?: string | null;
  action_proposal?: ActionProposal | null;
  planning_questions?: PlanningQuestionnaire | null;
}
