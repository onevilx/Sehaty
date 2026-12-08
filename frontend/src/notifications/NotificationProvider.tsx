import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useAuthenticatedRequest } from '../api/useAuthenticatedRequest';
import { useSocket } from '../hooks/useSocket';
import { ApiError } from '../api/api-client';

export interface Notification {
  id: string; userId: string; type: string; payload: { bookingId?: string; message?: string; reason?: string; position?: number; entity?: string; action?: string };
  isRead: boolean; createdAt: string;
}
interface State { items: Notification[]; unreadCount: number; loading: boolean; error: boolean }
interface Notifications extends State {
  canRead: boolean; canUpdate: boolean;
  reload: () => Promise<void>; markRead: (id: string) => Promise<void>; markAllRead: () => Promise<void>;
}
const Context = createContext<Notifications | null>(null);
const empty: State = { items: [], unreadCount: 0, loading: false, error: false };

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, hasPermission } = useAuth();
  const canRead = isAuthenticated && hasPermission('read', 'notification');
  const canUpdate = isAuthenticated && hasPermission('update', 'notification');
  const access = useRef({ canRead, canUpdate });
  access.current = { canRead, canUpdate };
  const request = useAuthenticatedRequest();
  const socket = useSocket();
  const [state, setState] = useState<State>(empty);
  const generation = useRef(0);
  const userId = user?.id;
  const activeUser = useRef(userId);
  activeUser.current = userId;
  const reload = useCallback(async () => {
    if (!canRead || !userId) return;
    const current = ++generation.current;
    setState((previous) => ({ ...previous, loading: true, error: false }));
    try {
      const [items, count] = await Promise.all([
        request<Notification[]>('/notifications'),
        request<{ count: number }>('/notifications/unread-count'),
      ]);
      if (current === generation.current && activeUser.current === userId && access.current.canRead) setState({ items, unreadCount: count.count, loading: false, error: false });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        if (current === generation.current && activeUser.current === userId) setState({ ...empty, error: true });
        return;
      }
      if (current === generation.current && activeUser.current === userId && access.current.canRead) setState((previous) => ({ ...previous, loading: false, error: true }));
    }
  }, [request, userId, canRead]);

  useEffect(() => {
    setState(empty);
    if (!canRead) return;
    void reload();
    const incoming = (notification: Notification) => {
      if (!access.current.canRead || notification.userId !== userId) return;
      setState((previous) => previous.items.some((item) => item.id === notification.id) ? previous : {
        ...previous, items: [notification, ...previous.items].slice(0, 50),
        unreadCount: previous.unreadCount + (notification.isRead ? 0 : 1),
      });
      void reload();
    };
    socket.on('notification', incoming);
    socket.on('connect', reload);
    return () => {
      generation.current++;
      socket.off('notification', incoming);
      socket.off('connect', reload);
    };
  }, [socket, userId, canRead, reload]);

  const markRead = async (id: string) => {
    if (!userId || !access.current.canUpdate) throw new ApiError('Permission required', 403);
    const notification = await request<Notification>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
    if (activeUser.current !== userId || !access.current.canRead) return;
    setState((previous) => ({ ...previous,
      unreadCount: Math.max(0, previous.unreadCount - (previous.items.some((item) => item.id === id && !item.isRead) ? 1 : 0)),
      items: previous.items.map((item) => item.id === id ? notification : item),
    }));
    await reload();
  };
  const markAllRead = async () => {
    if (!userId || !access.current.canUpdate) throw new ApiError('Permission required', 403);
    await request('/notifications/read-all', { method: 'POST' });
    if (activeUser.current !== userId || !access.current.canRead) return;
    setState((previous) => ({ ...previous, unreadCount: 0, items: previous.items.map((item) => ({ ...item, isRead: true })) }));
    await reload();
  };
  return <Context.Provider value={{ ...(canRead ? state : empty), canRead, canUpdate, reload, markRead, markAllRead }}>{children}</Context.Provider>;
}
export function useNotifications() {
  const context = useContext(Context);
  if (!context) throw new Error('useNotifications must be used inside NotificationProvider');
  return context;
}

