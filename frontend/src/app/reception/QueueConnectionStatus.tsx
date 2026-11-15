interface QueueConnectionStatusProps {
  state: "connected" | "reconnecting" | "disconnected" | "stale";
}

const CONNECTION_LABELS: Record<
  QueueConnectionStatusProps["state"],
  string
> = {
  connected: "Live updates connected",
  reconnecting: "Reconnecting to live updates",
  disconnected: "Live updates disconnected",
  stale: "Queue information may be outdated",
};

export function QueueConnectionStatus({
  state,
}: QueueConnectionStatusProps) {
  return (
    <div
      className={`live-queue-connection ${state}`}
      role="status"
      aria-live="polite"
    >
      {state === "connected" && <span aria-hidden="true">✓</span>}
      <span>{CONNECTION_LABELS[state]}</span>
    </div>
  );
}