import { Bell, Check, CheckCheck, X } from 'lucide-react';
import type { InAppNotification } from '../../types/etoda';
import { formatRelativeTime } from './StatusText';

interface NotificationsPanelProps {
  open: boolean;
  onClose: () => void;
  notifications: InAppNotification[];
  onMarkRead: (id: number) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
}

export function NotificationsPanel({
  open,
  onClose,
  notifications,
  onMarkRead,
  onMarkAllRead,
}: NotificationsPanelProps) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-900/30 backdrop-blur-[1px]">
      <div
        className="w-full max-w-md bg-white h-full border-l border-zinc-200 shadow-xl flex flex-col"
        role="dialog"
        aria-label="In-App Notifications"
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-zinc-200 gap-2">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">In-App Notifications</h2>
            <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
              {unreadCount} unread · {notifications.length} total
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ssu-maroon-700 hover:bg-ssu-maroon-50 rounded-md transition-colors whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-md transition-colors"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
          {notifications.length === 0 ? (
            <div className="px-4 sm:px-6 py-16 text-center">
              <Bell className="w-8 h-8 text-zinc-300 mx-auto mb-3" aria-hidden="true" />
              <p className="text-sm font-medium text-zinc-900">No notifications yet</p>
              <p className="text-xs text-zinc-500 mt-1">
                Booking submissions, driver assignments, and trip updates appear here.
              </p>
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={`px-4 sm:px-6 py-4 transition-colors ${
                  item.isRead ? 'bg-white' : 'bg-ssu-maroon-50/50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm leading-relaxed ${
                        item.isRead ? 'text-zinc-600' : 'text-zinc-900 font-medium'
                      }`}
                    >
                      {item.message}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-zinc-500 tabular-nums">
                      <span className="font-mono">
                        #BK-{String(item.bookingId).padStart(4, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(item.createdAt)}</span>
                      {!item.isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-ssu-maroon-700 font-medium">Unread</span>
                        </>
                      )}
                    </div>
                  </div>
                  {!item.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(item.id)}
                      className="p-1.5 text-ssu-maroon-700 hover:bg-ssu-maroon-100 rounded-md transition-colors shrink-0"
                      title="Mark as read"
                      aria-label="Mark notification as read"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
