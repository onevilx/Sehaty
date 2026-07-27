import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:3000';

let socket: Socket | null = null;

/** Get or create the shared Socket.IO connection */
function getSocket(): Socket {
  if (!socket) {
    socket = io(WS_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
  }
  return socket;
}

/**
 * Shared WebSocket hook for all devs.
 *
 * Usage:
 *   const socket = useSocket('user-uuid');
 *   useEffect(() => {
 *     socket.on('notification', (data) => { ... });
 *     return () => { socket.off('notification'); };
 *   }, [socket]);
 */
export function useSocket(userId?: string): Socket {
  const s = useRef(getSocket());

  useEffect(() => {
    const conn = s.current;

    // Authenticate once connected
    if (userId) {
      if (conn.connected) {
        conn.emit('auth', { userId });
      }
      conn.on('connect', () => {
        conn.emit('auth', { userId });
      });
    }

    return () => {
      conn.off('connect');
    };
  }, [userId]);

  return s.current;
}
