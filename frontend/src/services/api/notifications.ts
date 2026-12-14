import { apiClient } from './client';
import type {
  InAppNotification,
  MarkAllNotificationsReadResponse,
  UnreadNotificationCount,
} from '@/types/notification';

export const notificationService = {
  /**
   * List in-app notifications for the current user.
   */
  async listNotifications(unreadOnly = false): Promise<InAppNotification[]> {
    const query = unreadOnly ? '?unread_only=true' : '';
    return apiClient.get<InAppNotification[]>(`/notifications${query}`);
  },

  /**
   * Get count of unread notifications for badge display.
   */
  async getUnreadCount(): Promise<UnreadNotificationCount> {
    return apiClient.get<UnreadNotificationCount>('/notifications/unread-count');
  },

  /**
   * Mark a single notification as read.
   */
  async markRead(notificationId: number): Promise<InAppNotification> {
    return apiClient.patch<InAppNotification>(`/notifications/${notificationId}/read`);
  },

  /**
   * Mark all unread notifications as read.
   */
  async markAllRead(): Promise<MarkAllNotificationsReadResponse> {
    return apiClient.post<MarkAllNotificationsReadResponse>('/notifications/read-all');
  },
};
