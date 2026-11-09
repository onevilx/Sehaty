import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useNotifications } from '../../notifications/NotificationProvider';
import { SButton } from '../../components/ui/SButton';
import { InlineState } from '../../components/ui/InlineState';

export default function NotificationCenter() {
  const { t, i18n } = useTranslation();
  const { items, unreadCount, loading, error, markRead, markAllRead, reload } = useNotifications();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const action = async (operation: () => Promise<void>) => {
    setBusy(true); setFailed(false);
    try { await operation(); } catch { setFailed(true); } finally { setBusy(false); }
  };
  return <section>
    <div className="workspace-heading"><h1>{t('notifications.title')}</h1>
      <SButton variant="secondary" disabled={busy || !unreadCount} onClick={() => void action(markAllRead)}>{t('notifications.markAll')}</SButton>
    </div>
    {(error || failed) && <InlineState type="error" title={t('common.error')} message={t('common.requestFailed')} action={{ label: t('common.retry'), onClick: () => void reload() }} />}
    {loading && !items.length ? <InlineState type="loading" title={t('common.loading')} /> : !items.length ? <InlineState type="empty" title={t('notifications.empty')} message="" /> :
      <ul className="workspace-list">{items.map((notification) => <li key={notification.id} className={notification.isRead ? '' : 'notification-unread'}>
        <div><strong>{t(`notificationTypes.${notification.type}`, { defaultValue: t('notifications.update') })}</strong>
          <div>{notification.payload.reason && <p>{notification.payload.reason}</p>}</div>
          <small>{new Date(notification.createdAt).toLocaleString(i18n.language)}</small>
        </div>
        <div className="workspace-actions">
          {!notification.isRead && <SButton disabled={busy} variant="secondary" onClick={() => void action(() => markRead(notification.id))}>{t('notifications.markRead')}</SButton>}
          {notification.payload.bookingId && <Link to="/appointments">{t('notifications.appointment')}</Link>}
        </div>
      </li>)}</ul>}
  </section>;
}
