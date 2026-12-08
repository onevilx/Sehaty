import { createContext, useContext } from 'react';
import type { Socket } from 'socket.io-client';

export const SocketContext = createContext<Socket | null>(null);

export function useSocket(): Socket {
  const socket = useContext(SocketContext);

  if (!socket) {
    throw new Error('useSocket must be used inside SocketProvider');
  }

  return socket;
}

