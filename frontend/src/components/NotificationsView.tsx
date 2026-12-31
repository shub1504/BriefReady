import { Bell, CheckCheck, ExternalLink, LoaderCircle, Sparkles } from "lucide-react";
import type { NotificationItem } from "../types.ts";

type Props = {
  notifications: NotificationItem[];
  loading: boolean;
  onOpenProject: (projectId: string, notificationId: string) => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
};

function formatDateTime(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function NotificationsView({
  notifications,
  loading,
  onOpenProject,
  onMarkRead,
  onMarkAllRead,
}: Props) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <section className="notifications-page" aria-labelledby="notifications-heading">
      <div className="page-header">
        <div>
          <span className="eyebrow-pill">Account Activity</span>
          <h1 id="notifications-heading" className="page-title">
            Notifications
          </h1>
          <p className="page-subtitle">
            Whenever a client submits a form link, BriefReady automatically updates the matching project and notifies you here.
          </p>
        </div>
        {unreadCount > 0 && (
          <button type="button" className="btn-secondary" onClick={onMarkAllRead}>
            <CheckCheck size={16} />
            <span>Mark all read ({unreadCount})</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="surface-card empty-state">
          <LoaderCircle className="spin" size={26} />
          <h2>Loading notifications…</h2>
        </div>
      ) : notifications.length === 0 ? (
        <div className="surface-card empty-state">
          <div className="empty-icon">
            <Bell size={24} />
          </div>
          <h2>No notifications yet</h2>
          <p>
            Share a client form from any project’s Questions tab. When your client submits answers, you’ll see what was automatically updated right here.
          </p>
        </div>
      ) : (
        <ul className="notification-list">
          {notifications.map((item) => (
            <li
              key={item.id}
              className={item.isRead ? "notification-card read" : "notification-card unread"}
            >
              <div className="notification-icon-tile" aria-hidden="true">
                <Bell size={16} />
              </div>
              <div className="notification-main">
                <div className="notification-header">
                  {!item.isRead && <span className="unread-dot" aria-label="Unread" />}
                  <h2>{item.title}</h2>
                  <span className="notification-time">{formatDateTime(item.createdAt)}</span>
                </div>
                <p className="notification-message">{item.message}</p>
                {item.updatedFields.length > 0 && (
                  <div className="notification-fields">
                    <span className="updated-chip">
                      <Sparkles size={12} /> Auto-updated:
                    </span>
                    {item.updatedFields.map((fk) => (
                      <span key={fk} className="tag-pill">
                        {fk.split(":")[1]?.replaceAll("_", " ") ?? fk}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="notification-actions">
                {!item.isRead && (
                  <button
                    type="button"
                    className="btn-text"
                    onClick={() => onMarkRead(item.id)}
                  >
                    Mark read
                  </button>
                )}
                {item.projectId && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => onOpenProject(item.projectId!, item.id)}
                  >
                    <span>View project</span>
                    <ExternalLink size={14} />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
