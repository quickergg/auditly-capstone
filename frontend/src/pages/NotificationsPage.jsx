import { useEffect, useState } from 'react';
import api from '../api/client';

function timeAgo(dateStr) {
  const diff = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

const TYPE_LABEL = { result: 'Result', feedback: 'Feedback', system: 'System' };

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    const { data } = await api.get('/notifications');
    setNotifications(data.notifications);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function markRead(id) {
    await api.patch(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => n.notification_id === id ? { ...n, is_read: true } : n));
  }

  async function markAllRead() {
    await api.patch('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  if (loading) return <div className="empty">Loading…</div>;

  return (
    <>
      <div className="head">
        <div>
          <h1>Notifications</h1>
          <div className="sub">{unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}</div>
        </div>
        {unreadCount > 0 && (
          <button className="btn btn-secondary" onClick={markAllRead}>Mark all as read</button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="empty"><h3>No notifications yet</h3><p>You'll see results, feedback, and system updates here.</p></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notifications.map((n) => (
            <div key={n.notification_id} style={{
              background: n.is_read ? '#fff' : 'var(--mint)',
              borderRadius: 12,
              padding: '18px 20px',
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 16,
            }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                  <span style={{ fontWeight: 800, fontSize: 15, color: 'var(--moss)' }}>{n.title}</span>
                  <span className="pill muted" style={{ fontSize: 10 }}>{TYPE_LABEL[n.type] || n.type}</span>
                  {!n.is_read && <span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--sage)', display: 'inline-block' }} />}
                </div>
                <div style={{ color: 'var(--fg-2)', fontSize: 14 }}>{n.message}</div>
                <div style={{ color: 'var(--fg-4)', fontSize: 12, marginTop: 6 }}>{timeAgo(n.created_at)}</div>
              </div>
              {!n.is_read && (
                <button className="btn btn-secondary" style={{ padding: '8px 14px', fontSize: 12, whiteSpace: 'nowrap' }}
                        onClick={() => markRead(n.notification_id)}>
                  Mark as read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
