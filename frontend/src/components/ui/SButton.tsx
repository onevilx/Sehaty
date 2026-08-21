import React from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";

interface SButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  block?: boolean;
  icon?: React.ReactNode;
}

export function SButton({
  variant = "primary",
  loading = false,
  block = false,
  icon,
  children,
  disabled,
  style,
  ...props
}: SButtonProps) {
  const base: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    font: "600 13px var(--font-body)",
    letterSpacing: "0.01em",
    padding: "9px 16px",
    border: "1px solid transparent",
    background: "transparent",
    color: "var(--color-text)",
    cursor: disabled || loading ? "not-allowed" : "pointer",
    whiteSpace: "nowrap",
    textDecoration: "none",
    borderRadius: "0",
    opacity: disabled ? 0.45 : 1,
    width: block ? "100%" : undefined,
    ...style,
  };

  const variants: Record<ButtonVariant, React.CSSProperties> = {
    primary: {
      background: "var(--color-accent)",
      color: "var(--color-bg)",
      borderColor: "var(--color-accent)",
    },
    secondary: {
      background: "transparent",
      borderColor: "var(--color-text)",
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

  return (
    <button
      style={{ ...base, ...variants[variant] }}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <i
          className="ph-duotone ph-spinner"
          style={{ animation: "spin 1s linear infinite", fontSize: "1.05em" }}
        />
      )}
      {!loading && icon}
      {children}
    </button>
  );
}
