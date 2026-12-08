import React from "react";

interface AppCardProps {
  children: React.ReactNode;
  style?: React.CSSProperties;
  onClick?: () => void;
}

export function AppCard({ children, style, onClick }: AppCardProps) {
  return (
    <div
      onClick={onClick}
      style={{
        background: "var(--color-surface)",
        borderRadius: "var(--card-radius, 0px)",
        border: "var(--card-border, none)",
        padding: "var(--card-padding, 13px 15px)",
        cursor: onClick ? "pointer" : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: string | number;
  unit?: string;
  trend?: { direction: "up" | "down"; text: string };
  style?: React.CSSProperties;
}

export function KpiCard({ label, value, unit, trend, style }: KpiCardProps) {
  return (
    <AppCard style={style}>
      <div className="k">{label}</div>
      <b
        style={{
          display: "block",
          fontFamily: "var(--font-heading)",
          fontWeight: 600,
          fontSize: "31px",
          lineHeight: 1,
          letterSpacing: "-0.025em",
        }}
        className="num"
      >
        {value}
        {unit && (
          <span style={{ fontSize: "15px", fontWeight: 400 }}> {unit}</span>
        )}
      </b>
      {trend && (
        <div
          style={{ fontSize: "11.5px", display: "flex", gap: "5px", alignItems: "center" }}
          className="mut"
        >
          <i
            className={`ph-duotone ph-trend-${trend.direction}`}
            style={{
              color:
                trend.direction === "up"
                  ? "var(--color-accent-2-700)"
                  : "var(--color-accent-700)",
            }}
          />
          {trend.text}
        </div>
      )}
    </AppCard>
  );
}

