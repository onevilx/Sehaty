import { useEffect, useState, type ReactNode } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../auth/AuthContext';
import { SocketContext } from './useSocket';

const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:3000';

export function SocketProvider({ children }: { children: ReactNode }) {
  const { accessToken, isAuthenticated, loading } = useAuth();

  const [socket] = useState(() =>
    io(WS_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    }),
  );

  useEffect(() => {
    function resetConnection() {
      socket.disconnect();
      socket.auth = {};

      // Prevent buffered events crossing between sessions.
      socket.sendBuffer.length = 0;
      socket.receiveBuffer.length = 0;
    }

    if (loading || !isAuthenticated || !accessToken) {
      resetConnection();
      return;
    }

    socket.auth = { token: accessToken };
    socket.connect();

    return resetConnection;
  }, [socket, accessToken, isAuthenticated, loading]);

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  );
}
