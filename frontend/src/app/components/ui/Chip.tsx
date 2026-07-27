import React, { ButtonHTMLAttributes, ReactNode } from "react";

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  selected?: boolean;
  dot?: string;   /* CSS color value referencing a token, e.g. "var(--spring)" */
  icon?: ReactNode;
}

export function Chip({
  label,
  selected = false,
  dot,
  icon,
  className = "",
  style: externalStyle,
  ...rest
}: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      {...rest}
      className={[
        "inline-flex items-center gap-[var(--space-2)]",
        "ps-[var(--space-3)] pe-[var(--space-3)] h-8",
        "rounded-[var(--radius-pill)] border font-medium transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-paper",
        "disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none",
        selected
          ? "bg-spring text-on-brand border-spring"
          : "bg-fog text-forest border-line hover:border-line-strong",
        className,
      ].join(" ")}
      style={{
        fontFamily: "'IBM Plex Sans Arabic', sans-serif",
        fontSize: "13px",
        lineHeight: "16px",
        ...externalStyle,
      }}
    >
      {dot && (
        <span
          aria-hidden="true"
          className="size-2 rounded-full flex-shrink-0"
          style={{ background: dot }}
        />
      )}
      {icon && (
        <span aria-hidden="true" className="size-4 flex-shrink-0 flex items-center justify-center">
          {icon}
        </span>
      )}
      {label}
    </button>
  );
}
