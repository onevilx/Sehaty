import React from "react";
import { useTranslation } from "react-i18next";

type BadgeFamily = "neutral" | "accent" | "accent-2" | "outline";

const STATUS_MAP: Record<string, BadgeFamily> = {
  WAITING: "accent",
  CALLED: "accent-2",
  IN_QUEUE: "accent",
  IN_PROGRESS: "accent",
  DONE: "outline",
  AVAILABLE: "outline",
  BOOKED: "accent",
  HELD: "neutral",
  BLOCKED: "neutral",
  // Booking statuses
  DRAFT: "neutral",
  SUBMITTED: "neutral",
  IN_REVIEW: "accent",
  CHANGES_REQUESTED: "accent-2",
  APPROVED: "accent",
  CHECKED_IN: "accent",
  QUEUED: "accent",
  IN_CONSULTATION: "accent",
  ROUTED: "neutral",
  COMPLETED: "outline",
  REJECTED: "accent-2",
  NO_SHOW: "accent-2",
  CANCELLED: "neutral",
  EXPIRED: "neutral",
  // Document statuses
  VALID: "accent",
  AWAITING_CHECK: "neutral",
  ILLEGIBLE: "accent-2",
  EXPIRED_DOCUMENT: "accent-2",
  NOT_REQUIRED: "neutral",
  // Presence
  ONLINE: "accent",
  AWAY: "neutral",
  OFFLINE: "neutral",
  // Roles
  GUEST: "outline",
  PATIENT: "neutral",
  RECEPTIONIST: "neutral",
  DOCTOR: "neutral",
  ADMIN: "accent-2",
};

const FAMILY_STYLES: Record<BadgeFamily, React.CSSProperties> = {
  neutral: {
    background: "var(--color-neutral-300)",
    color: "var(--color-text)",
  },
  accent: {
    background: "var(--color-accent-200)",
    color: "var(--color-accent-900)",
  },
  "accent-2": {
    background: "var(--color-accent-2-100)",
    color: "var(--color-accent-2-800)",
  },
  outline: {
    background: "transparent",
    color: "var(--color-text)",
    border: "1px solid var(--color-divider)",
  },
};

interface StatusBadgeProps {
  status: string;
  label?: string;
  icon?: React.ReactNode;
  style?: React.CSSProperties;
}

export function StatusBadge({ status, label, icon, style }: StatusBadgeProps) {
  const { t } = useTranslation();
  const family = STATUS_MAP[status] ?? "neutral";
  const display =
    label ?? t(`status.${status}`, { defaultValue: status.replace(/_/g, " ") });

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        fontSize: "var(--badge-font-size, 10.5px)",
        fontWeight: 600,
        textTransform:
          "var(--badge-case, uppercase)" as React.CSSProperties["textTransform"],
        letterSpacing: "var(--badge-spacing, 0.04em)",
        padding: "3px 8px",
        borderRadius: "var(--badge-radius, 0px)",
        border: "1px solid transparent",
        ...FAMILY_STYLES[family],
        ...style,
      }}
    >
      {icon}
      {display}
    </span>
  );
}
