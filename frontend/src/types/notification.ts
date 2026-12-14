import type { RevisionTargetType } from './revision';

export interface InAppNotification {
  id: number;
  notification_type: string;
  title: string;
  message: string;
  schedule_id: number | null;
  target_type: RevisionTargetType | null;
  target_id: number | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface UnreadNotificationCount {
  unread_count: number;
}

export interface MarkAllNotificationsReadResponse {
  marked_count: number;
}
