import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { api, apiList } from '../services/api';
import { useResource } from '../hooks/useResource';
import { useSocketEvent } from '../hooks/useSocketEvent';
import { shortDate } from '../utils/format';

export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const load = useCallback(() => apiList('/notifications', { query: { limit: 15 } }), []);
  const { data, setData, reload } = useResource(load, { items: [], meta: {} });

  const onNew = useCallback(
    (notification) =>
      setData((current) => ({
        items: [notification, ...current.items].slice(0, 15),
        meta: {
          ...current.meta,
          unreadCount: (current.meta.unreadCount ?? 0) + 1,
        },
      })),
    [setData],
  );
  useSocketEvent('notification:new', onNew);

  const markAll = async () => {
    await api.post('/notifications/read-all');
    reload();
  };

  const unread = data.meta.unreadCount ?? 0;

  return (
    <div className="bell-wrapper">
      <button type="button" className="cart-button" onClick={() => setOpen(!open)} aria-label="Notifications">
        <Bell size={18} />
        {unread > 0 && <span className="cart-badge">{unread}</span>}
      </button>
      {open && (
        <div className="bell-dropdown">
          <div className="bell-head">
            <strong>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="link-button" onClick={markAll}>
                Mark all read
              </button>
            )}
          </div>
          {data.items.length === 0 && <p className="muted">You're all caught up.</p>}
          {data.items.map((n) => (
            <Link
              key={n.id}
              to={n.link || '#'}
              onClick={() => setOpen(false)}
              className={`bell-item ${n.read ? '' : 'unread'}`}
            >
              <strong>{n.title}</strong>
              <span>{n.body}</span>
              <small>{shortDate(n.createdAt)}</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
