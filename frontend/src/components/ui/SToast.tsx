import React from "react";
import { useTranslation } from "react-i18next";
import { SButton } from "./SButton";

interface ToastProps {
  type: "success" | "error" | "info";
  title: string;
  message?: string;
  onDismiss?: () => void;
  action?: { label: string; onClick: () => void };
}

const ICONS: Record<string, { icon: string; color: string }> = {
  success: { icon: "ph-check-circle", color: "var(--color-accent-700)" },
  error: { icon: "ph-warning-circle", color: "var(--color-accent-2-700)" },
  info: { icon: "ph-info", color: "var(--color-accent-700)" },
};

export function SToast({
  type,
  title,
  message,
  onDismiss,
  action,
}: ToastProps) {
  const { t } = useTranslation();
  const { icon, color } = ICONS[type];
  return (
    <div
      style={{
        display: "flex",
        gap: "10px",
        padding: "11px 13px",
        background: "var(--color-bg)",
        borderRadius: "0",
        boxShadow: "var(--shadow-md)",
        alignItems: "flex-start",
        width: "322px",
      }}
    >
      <i className={`ph-duotone ${icon}`} style={{ fontSize: "19px", color }} />
      <div style={{ fontSize: "12.5px", flex: 1 }}>
        <b>{title}</b>
        {message && <div className="mut">{message}</div>}
        {action && (
          <SButton
            variant="ghost"
            onClick={action.onClick}
            style={{
              cursor: "pointer",
              fontSize: "12px",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
              marginTop: "4px",
              display: "block",
            }}
          >
            {action.label}
          </SButton>
        )}
      </div>
      {onDismiss && (
        <SButton
          variant="ghost"
          onClick={onDismiss}
          style={{
            cursor: "pointer",
            width: "30px",
            height: "30px",
            display: "grid",
            placeItems: "center",
            borderRadius: "0",
            fontSize: "17px",
          }}
          aria-label={t("interface.dismiss")}
        >
          <i className="ph-duotone ph-x" />
        </SButton>
      )}
    </div>
  );
}

