import type { ButtonHTMLAttributes } from "react";
import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import "./RefreshButton.css";

type RefreshButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & { loading?: boolean };

export function RefreshButton({
  loading = false,
  disabled,
  className,
  ...props
}: RefreshButtonProps) {
  const { t } = useTranslation();
  return (
    <button
      aria-label={t("common.refresh")}
      title={t("common.refresh")}
      {...props}
      type="button"
      className={["s-refresh-button", className].filter(Boolean).join(" ")}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      <RefreshCw size={15} aria-hidden="true" />
    </button>
  );
}

