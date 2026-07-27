import React, { InputHTMLAttributes, useId } from "react";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  hint?: string;
  error?: string;
}

export function Input({ label, hint, error, disabled, className = "", ...rest }: InputProps) {
  const id = useId();
  const hasError = Boolean(error);

  return (
    <div className="flex flex-col gap-[var(--space-2)] w-full">
      <label
        htmlFor={id}
        className="text-forest select-none"
        style={{
          fontFamily: "'IBM Plex Sans Arabic', sans-serif",
          fontSize: "13px",
          lineHeight: "16px",
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        }}
      >
        {label}
      </label>

      <input
        {...rest}
        id={id}
        disabled={disabled}
        className={[
          "w-full h-14 ps-[var(--space-6)] pe-[var(--space-6)]",
          "rounded-[var(--radius-pill)] border bg-paper text-forest",
          "placeholder:text-slate transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest",
          "focus-visible:ring-offset-2 focus-visible:ring-offset-paper",
          hasError ? "border-coral-ink" : "border-line-strong",
          disabled ? "opacity-50 cursor-not-allowed bg-fog pointer-events-none" : "",
          className,
        ].join(" ")}
        style={{
          fontFamily:  "'IBM Plex Sans Arabic', sans-serif",
          fontSize:    "17px",
          lineHeight:  "28px",
          /* Guarantee coral-ink via inline style — fixes class-resolution edge case */
          borderColor: hasError ? "var(--coral-ink)" : undefined,
        }}
      />

      {(error || hint) && (
        <p
          className={hasError ? "text-coral-ink" : "text-slate"}
          style={{
            fontFamily: "'IBM Plex Sans Arabic', sans-serif",
            fontSize:   "15px",
            lineHeight: "24px",
            /* Explicit colour pin — coral-ink #B3301C, not amber-ink */
            color: hasError ? "var(--coral-ink)" : undefined,
          }}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
