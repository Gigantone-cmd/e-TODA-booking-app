import { UserRole } from '../domain/enums.ts';
import type { InAppNotification } from '../domain/types.ts';
import { persistence } from '../infrastructure/database.ts';

export const notificationService = {
  async listForUser(userId: number): Promise<InAppNotification[]> {
    return persistence.listNotificationsForUser(userId);
  },

  async notifyUser(
    userId: number,
    bookingId: number,
    message: string,
  ): Promise<InAppNotification> {
    return persistence.createNotification({
      userId,
      bookingId,
      message,
      createdAt: new Date().toISOString(),
      isRead: false,
    });
  },

  async notifyDispatchers(bookingId: number, message: string): Promise<void> {
    const users = await persistence.listUsers();
    const dispatchers = users.filter((u) => u.role === UserRole.DISPATCHER);
    for (const dispatcher of dispatchers) {
      await this.notifyUser(dispatcher.id, bookingId, message);
    }
  },

  async markRead(notificationId: number, userId: number): Promise<InAppNotification | undefined> {
    return persistence.markNotificationRead(notificationId, userId);
  },

  async markAllRead(userId: number): Promise<number> {
    return persistence.markAllNotificationsRead(userId);
  },
};
