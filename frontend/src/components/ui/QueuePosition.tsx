import React from "react";

interface QueuePositionProps {
  position: number;
  eta?: string;
  total?: number;
  style?: React.CSSProperties;
}

export function QueuePosition({ position, eta, total, style }: QueuePositionProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "12px",
        padding: "14px 16px",
        background: "var(--color-surface)",
        ...style,
      }}
    >
      <div
        style={{
          width: "48px",
          height: "48px",
          display: "grid",
          placeItems: "center",
          background: "var(--color-accent)",
          color: "#fff",
          fontFamily: "var(--font-heading)",
          fontWeight: 700,
          fontSize: "22px",
          borderRadius: "0",
        }}
        className="num"
      >
        {position}
      </div>
      <div>
        <div style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "15px" }}>
          Position {position}{total ? ` of ${total}` : ""}
        </div>
        {eta && (
          <div className="mut" style={{ fontSize: "12.5px", display: "flex", gap: "6px", alignItems: "center" }}>
            <span
              style={{
                width: "7px",
                height: "7px",
                borderRadius: "50%",
                background: "var(--color-accent)",
                animation: "pulse 1.6s ease-in-out infinite",
                flexShrink: 0,
              }}
            />
            Estimated wait: {eta}
          </div>
        )}
      </div>
    </div>
  );
}

