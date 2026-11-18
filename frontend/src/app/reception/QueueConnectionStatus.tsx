import { useTranslation } from "react-i18next";

interface QueueConnectionStatusProps {
  state: "connected" | "reconnecting" | "disconnected" | "stale";
}

export function QueueConnectionStatus({
  state,
}: QueueConnectionStatusProps) {
  const { t } = useTranslation("reception");

  return (
    <div
      className={`live-queue-connection ${state}`}
      role="status"
      aria-live="polite"
    >
      {state === "connected" && <span aria-hidden="true">✓</span>}
      <span>{t(`queue.connection.${state}`)}</span>
    </div>
  );
}
