import type { ReactNode } from "react";
import emptyDocument from "../../assets/shared/empty-document.svg";
import { SButton, SButtonLink } from "./SButton";
import "./EmptyState.css";

export interface EmptyStateProps {
  title: ReactNode;
  message?: ReactNode;
  icon?: ReactNode;
  action?: { label: string } & ({ onClick: () => void } | { to: string });
  density?: "standard" | "compact";
}

export function EmptyState({
  title,
  message,
  icon,
  action,
  density = "standard",
}: EmptyStateProps) {
  return (
    <div className={`empty-state empty-state--${density}`}>
      <span className="empty-state__icon" aria-hidden="true">
        {icon ?? <img src={emptyDocument} alt="" />}
      </span>
      {density === "compact" ? (
        <p className="empty-state__title">{title}</p>
      ) : (
        <h3 className="empty-state__title">{title}</h3>
      )}
      {message && <p className="empty-state__message">{message}</p>}
      {action && (
        "to" in action ? (
          <SButtonLink variant="secondary" to={action.to}>{action.label}</SButtonLink>
        ) : (
          <SButton variant="secondary" onClick={action.onClick}>{action.label}</SButton>
        )
      )}
    </div>
  );
}

