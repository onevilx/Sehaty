import React from "react";
import { Link, type LinkProps } from "react-router";

type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
interface ButtonAppearance {
  variant?: ButtonVariant;
  block?: boolean;
  icon?: React.ReactNode;
}
interface SButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    ButtonAppearance {
  loading?: boolean;
}
const variants: Record<ButtonVariant, React.CSSProperties> = {
  primary: {
    background: "var(--color-accent)",
    color: "var(--button-primary-text, var(--color-bg))",
    borderColor: "var(--color-accent)",
  },
  secondary: {
    background: "var(--button-secondary-bg, transparent)",
    borderColor: "var(--button-secondary-border, var(--color-text))",
    color: "var(--color-text)",
  },
  ghost: {
    background: "transparent",
    borderColor: "transparent",
    color: "var(--color-text)",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    padding: "4px 2px",
  },
  destructive: {
    background: "var(--color-accent-2-600)",
    color: "#fff",
    borderColor: "var(--color-accent-2-600)",
  },
};
function appearance(
  variant: ButtonVariant,
  block: boolean,
  disabled = false,
): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    font: "var(--button-font, 600 13px var(--font-body))",
    letterSpacing: "0.01em",
    padding: "var(--button-padding, 9px 16px)",
    border: "1px solid transparent",
    cursor: disabled ? "not-allowed" : "pointer",
    whiteSpace: "nowrap",
    textDecoration: "none",
    borderRadius: "var(--button-radius, 0px)",
    minHeight: "var(--button-height, 40px)",
    opacity: disabled ? 0.45 : 1,
    width: block ? "100%" : undefined,
    ...variants[variant],
  };
}
export const SButton = React.forwardRef<HTMLButtonElement, SButtonProps>(
  function SButton(
    {
      variant = "primary",
      loading = false,
      block = false,
      icon,
      children,
      disabled,
      style,
      className,
      type = "button",
      ...props
    },
    ref,
  ) {
    const unavailable = Boolean(disabled || loading);
    return (
      <button
        ref={ref}
        {...props}
        type={type}
        className={["s-button", className].filter(Boolean).join(" ")}
        style={{ ...appearance(variant, block, unavailable), ...style }}
        disabled={unavailable}
        aria-busy={loading || props["aria-busy"] || undefined}
      >
        {loading ? (
          <span className="s-button-spinner" aria-hidden="true" />
        ) : (
          icon
        )}
        {children}
      </button>
    );
  },
);
export function SButtonLink({
  variant = "primary",
  block = false,
  icon,
  children,
  style,
  className,
  ...props
}: LinkProps & ButtonAppearance) {
  return (
    <Link
      {...props}
      className={["s-button", className].filter(Boolean).join(" ")}
      style={{ ...appearance(variant, block), ...style }}
    >
      {icon}
      {children}
    </Link>
  );
}

