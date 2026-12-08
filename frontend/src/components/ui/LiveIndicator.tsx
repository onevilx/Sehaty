import React, { useEffect, useState } from "react";
import { useTranslation } from 'react-i18next';
import { useSocket } from '../../hooks/useSocket';

type ConnectionState = "live" | "reconnecting" | "offline";

interface LiveIndicatorProps {
  state?: ConnectionState;
}

export function LiveIndicator({ state: supplied }: LiveIndicatorProps) {
  const socket = useSocket();
  const { t } = useTranslation();
  const [connected, setConnected] = useState(socket.connected);
  useEffect(() => {
    const update = () => setConnected(socket.connected);
    socket.on('connect', update); socket.on('disconnect', update);
    return () => { socket.off('connect', update); socket.off('disconnect', update); };
  }, [socket]);
  const state = supplied ?? (connected ? 'live' : 'offline');
  const colors: Record<ConnectionState, string> = {
    live: "var(--color-accent)",
    reconnecting: "var(--color-accent-2-600)",
    offline: "var(--color-neutral-400)",
  };
  const labels: Record<ConnectionState, string> = {
    live: "Live",
    reconnecting: "Reconnecting…",
    offline: "Offline",
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "6px",
        fontSize: "11.5px",
      }}
      className="mut"
    >
      <span
        style={{
          width: "7px",
          height: "7px",
          borderRadius: "50%",
          background: colors[state],
          animation: state === "live" ? "pulse 1.6s ease-in-out infinite" : undefined,
          flexShrink: 0,
        }}
      />
      {t(`connection.${state}`, { defaultValue: labels[state] })}
    </div>
  );
}

