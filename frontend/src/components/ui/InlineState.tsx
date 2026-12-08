import React from "react";
import { useTranslation } from "react-i18next";
import { EmptyState, type EmptyStateProps } from "./EmptyState";
import { SButton } from "./SButton";

interface InlineStateProps {
  type: "loading" | "empty" | "error" | "403" | "404" | "500";
  title?: string;
  message?: string;
  action?: { label: string; onClick: () => void };
  density?: EmptyStateProps["density"];
  icon?: EmptyStateProps["icon"];
}

const DEFAULTS: Record<
  string,
  { title: string; message: string; icon: string }
> = {
  loading: { title: "Loading…", message: "", icon: "ph-spinner" },
  empty: {
    title: "Nothing here yet",
    message: "This page will show content once data is available.",
    icon: "ph-tray",
  },
  error: {
    title: "Something went wrong",
    message: "We could not load this page. Try refreshing.",
    icon: "ph-warning",
  },
  "403": {
    title: "Access denied",
    message: "You do not have permission to view this page.",
    icon: "ph-lock-key",
  },
  "404": {
    title: "Page not found",
    message: "The page you're looking for doesn't exist.",
    icon: "ph-file-dashed",
  },
  "500": {
    title: "Server error",
    message: "Something went wrong on our end. Please try again.",
    icon: "ph-cloud-x",
  },
};

export function InlineState({
  type,
  title,
  message,
  action,
  density,
  icon,
}: InlineStateProps) {
  const { t } = useTranslation();
  const d = DEFAULTS[type];
  const keys = {
    loading: ["loading", ""],
    empty: ["emptyTitle", "emptyMessage"],
    error: ["errorTitle", "errorMessage"],
    "403": ["forbiddenTitle", "forbiddenMessage"],
    "404": ["notFoundTitle", "notFoundMessage"],
    "500": ["serverTitle", "serverMessage"],
  }[type];
  if (type === "empty") {
    return (
      <EmptyState
        title={title ?? t("interface.emptyTitle")}
        message={message ?? (title ? undefined : t("interface.emptyMessage"))}
        action={action}
        density={density}
        icon={icon}
      />
    );
  }
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "12px",
        padding: "60px 40px",
        textAlign: "center",
      }}
    >
      <i
        className={`ph-duotone ${d.icon}`}
        style={{
          fontSize: "40px",
          color: "color-mix(in srgb, var(--color-text) 30%, transparent)",
          animation: type === "loading" ? "spin 1s linear infinite" : undefined,
        }}
      />
      <div>
        <h3 style={{ margin: "0 0 4px", fontSize: "18px" }}>
          {title ?? t(`interface.${keys[0]}`)}
        </h3>
        <p
          className="mut"
          style={{ margin: 0, fontSize: "13.5px", maxWidth: "44ch" }}
        >
          {message ?? (keys[1] ? t(`interface.${keys[1]}`) : "")}
        </p>
      </div>
      {action && (
        <SButton variant="secondary" onClick={action.onClick}>
          {action.label}
        </SButton>
      )}
    </div>
  );
}

export function Skeleton({
  width = "100%",
  height = "16px",
}: {
  width?: string;
  height?: string;
}) {
  return (
    <div
      style={{
        width,
        height,
        borderRadius: "0",
        background:
          "linear-gradient(100deg, color-mix(in srgb, var(--color-text) 8%, transparent) 30%, color-mix(in srgb, var(--color-text) 15%, transparent) 50%, color-mix(in srgb, var(--color-text) 8%, transparent) 70%)",
      }}
    />
  );
}

