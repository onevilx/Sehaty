import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../../auth/AuthContext";
import { InlineState } from "../../../components/ui/InlineState";
import { StudioDialog } from "../../doctor/StudioDialog";
import type { OverviewResource } from "./overview-types";
import "../../../styles/studio.css";
import "../../../styles/admin-overview.css";

const assets = import.meta.glob("../../../assets/admin-overview/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export function OverviewIcon({ name }: { name: string }) {
  return (
    <img
      className={`overview-icon overview-icon-${name}`}
      src={assets[`../../../assets/admin-overview/${name}.svg`]}
      alt=""
    />
  );
}

export function OverviewAccess({ children }: { children: ReactNode }) {
  const { hasPermission } = useAuth();
  const { t } = useTranslation();
  if (!hasPermission("read", "analytics"))
    return (
      <section className="admin-overview">
        <InlineState
          type="empty"
          density="compact"
          title={t("adminOverview.accessTitle")}
          message={t("adminOverview.accessMessage")}
        />
      </section>
    );
  return children;
}

export function OverviewLoading({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <section className="admin-overview" aria-busy="true" aria-label={title}>
      <h1>{title}</h1>
      <span className="shell-sr-only" role="status">
        {t("common.loading")}
      </span>
      <div className="overview-kpis">
        {[0, 1, 2].map((key) => (
          <div className="overview-skeleton" key={key} />
        ))}
      </div>
      <div className="overview-skeleton overview-skeleton-chart" />
    </section>
  );
}

export function OverviewDialog({
  open,
  onOpenChange,
  title,
  children,
  className = "",
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <StudioDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      className={`admin-dialog ${className}`}
    >
      <button
        type="button"
        className="overview-dialog-close"
        onClick={() => onOpenChange(false)}
        aria-label={t("common.close")}
      >
        <OverviewIcon name="range-close" />
      </button>
      {children}
    </StudioDialog>
  );
}

export function ResourceIdentity({
  resource,
  avatar = false,
}: {
  resource: OverviewResource;
  avatar?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <span className="overview-resource-identity">
      {avatar && (
        <span className="overview-resource-avatar">
          {resource.type === "MACHINE" ? (
            <OverviewIcon name="machine" />
          ) : (
            resource.name
              .trim()
              .split(/\s+/)
              .filter((part) => !/^dr\.?$/i.test(part))
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
          )}
        </span>
      )}
      <span>
        <strong dir="auto">{resource.name}</strong>
        <small>{t(`adminOverview.types.${resource.type}`)}</small>
      </span>
    </span>
  );
}

export function ResourceAvailability({
  status,
}: {
  status: OverviewResource["status"];
}) {
  const { t } = useTranslation();
  return (
    <span className={`overview-status overview-status-${status.toLowerCase()}`}>
      {status === "BROKEN" ? (
        <OverviewIcon name="broken" />
      ) : (
        <span className="overview-status-symbol" aria-hidden="true" />
      )}
      {t(`adminOverview.availability.${status}`)}
    </span>
  );
}

export function overviewDate(
  date: string,
  locale: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) {
  return new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: "UTC",
    numberingSystem: locale.startsWith("ar") ? "arab" : undefined,
  }).format(new Date(`${date}T12:00:00Z`));
}

export function overviewRange(from: string, to: string, locale: string) {
  const format = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: locale.startsWith("ar") ? "arab" : undefined,
  });
  return format.formatRange(
    new Date(`${from}T12:00:00Z`),
    new Date(`${to}T12:00:00Z`),
  );
}

export function overviewNumber(value: number | null, locale: string) {
  return value === null
    ? "—"
    : new Intl.NumberFormat(locale, {
        numberingSystem: locale.startsWith("ar") ? "arab" : undefined,
      }).format(value);
}
