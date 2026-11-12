import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:3000';

let socket: Socket | null = null;
let activeAccessToken: string | null = null;

/** Get or create the shared Socket.IO connection */
function getSocket(): Socket {
  if (!socket) {
    socket = io(WS_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: false,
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
 *   const socket = useSocket(accessToken);
 *   useEffect(() => {
 *     socket.on('notification', (data) => { ... });
 *     return () => { socket.off('notification'); };
 *   }, [socket]);
 */
export function useSocket(accessToken?: string | null): Socket {
  const s = useRef(getSocket());

  useEffect(() => {
    const conn = s.current;

    if (!accessToken) {
      activeAccessToken = null;
      conn.disconnect();
      return;
    }

    const tokenChanged = activeAccessToken !== accessToken;
    activeAccessToken = accessToken;
    conn.auth = { token: accessToken };

    if (tokenChanged && conn.connected) {
      conn.disconnect();
    }

    if (!conn.connected) {
      conn.connect();
    }
  }, [accessToken]);

  return s.current;
}
