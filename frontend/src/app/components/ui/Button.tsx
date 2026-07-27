import React, { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    "bg-spring text-on-brand border-transparent hover:bg-spring/80 active:bg-spring/60",
  secondary:
    "bg-paper text-forest border-line-strong hover:bg-fog active:bg-fog/80",
  ghost:
    "bg-transparent text-forest border-transparent hover:bg-fog active:bg-fog/80",
  danger:
    "bg-coral-ink text-paper border-transparent hover:bg-coral-ink/85 active:bg-coral-ink/70",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-10 ps-4 pe-4 text-sm",
  md: "h-12 ps-5 pe-5 text-base",
  lg: "h-14 ps-6 pe-6 text-base",
};

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-4 rounded-full border-2 border-current border-t-transparent animate-spin"
    />
  );
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  children,
  className = "",
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    /*
     * The outer span extends the tap-target of sm buttons to 48 px (min-h-12)
     * without changing the button's visual 40 px height.
     */
    <span className={`inline-flex items-center ${size === "sm" ? "min-h-12" : ""}`}>
      <button
        {...rest}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={[
          "inline-flex items-center justify-center rounded-[var(--radius-pill)]",
          "border font-semibold transition-colors duration-150 whitespace-nowrap",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest",
          "focus-visible:ring-offset-2 focus-visible:ring-offset-paper",
          "disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none",
          VARIANT[variant],
          SIZE[size],
          className,
        ].join(" ")}
      >
        {/*
         * Text and spinner share one CSS Grid cell so the button width is held
         * by the invisible label layer while loading — no layout shift.
         */}
        <span className="grid grid-cols-1 items-center justify-items-center">
          <span
            className="col-start-1 row-start-1 transition-opacity"
            aria-hidden={loading || undefined}
            style={{ opacity: loading ? 0 : 1 }}
          >
            {children}
          </span>
          <span
            className="col-start-1 row-start-1 transition-opacity"
            style={{ opacity: loading ? 1 : 0 }}
          >
            <Spinner />
          </span>
        </span>
      </button>
    </span>
  );
}
