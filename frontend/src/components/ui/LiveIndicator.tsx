import React from "react";

type ConnectionState = "live" | "reconnecting" | "offline";

interface LiveIndicatorProps {
  state?: ConnectionState;
}

export function LiveIndicator({ state = "live" }: LiveIndicatorProps) {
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
      {labels[state]}
    </div>
  );
}
