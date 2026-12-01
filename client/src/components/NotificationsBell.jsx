import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { api, apiList } from '../services/api';
import { useResource } from '../hooks/useResource';
import { useSocketEvent } from '../hooks/useSocketEvent';
import { useUi } from '../hooks/useUi';
import { shortDate } from '../utils/format';

export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const { toast } = useUi();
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

  const save = async (request) => {
    try {
      await request();
    } catch {
      toast('Could not update your notifications. Please try again.');
      reload();
    }
  };

  const markAll = () =>
    save(async () => {
      await api.post('/notifications/read-all');
      reload();
    });

  const openItem = (notification) => {
    if (notification.link) setOpen(false);
    if (notification.read) return;
    setData((current) => ({
      items: current.items.map((item) => (item.id === notification.id ? { ...item, read: true } : item)),
      meta: { ...current.meta, unreadCount: Math.max(0, (current.meta.unreadCount ?? 0) - 1) },
    }));
    save(() => api.patch(`/notifications/${notification.id}/read`));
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
          {data.items.map((n) => {
            const Item = n.link ? Link : 'button';
            return (
              <Item
                key={n.id}
                {...(n.link ? { to: n.link } : { type: 'button' })}
                onClick={() => openItem(n)}
                className={`bell-item ${n.read ? '' : 'unread'}`}
              >
                <strong>{n.title}</strong>
                <span>{n.body}</span>
                <small>{shortDate(n.createdAt)}</small>
              </Item>
            );
          })}
        </div>
      )}
    </div>
  );
}
