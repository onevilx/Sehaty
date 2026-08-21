import React from "react";

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  success?: string;
  hint?: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export function FormField({
  label,
  htmlFor,
  required,
  error,
  success,
  hint,
  children,
  style,
}: FormFieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "5px", ...style }}>
      <label
        htmlFor={htmlFor}
        style={{
          fontSize: "11.5px",
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          color: "color-mix(in srgb, var(--color-text) 65%, transparent)",
        }}
      >
        {label}
        {required && <span className="mut"> (required)</span>}
      </label>
      {children}
      {error && (
        <div
          style={{
            fontSize: "11.5px",
            marginTop: "4px",
            color: "var(--color-accent-2-700)",
            display: "flex",
            gap: "5px",
            alignItems: "center",
          }}
        >
          <i className="ph-duotone ph-warning-circle" />
          {error}
        </div>
      )}
      {success && (
        <div
          style={{
            fontSize: "11.5px",
            marginTop: "4px",
            color: "var(--color-accent-700)",
            display: "flex",
            gap: "5px",
            alignItems: "center",
          }}
        >
          <i className="ph-duotone ph-check-circle" />
          {success}
        </div>
      )}
      {hint && !error && !success && (
        <div className="mut" style={{ fontSize: "11.5px", marginTop: "4px" }}>
          {hint}
        </div>
      )}
    </div>
  );
}

export function SInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { style, ...rest } = props;
  return (
    <input
      style={{
        font: "400 13.5px var(--font-body)",
        color: "var(--color-text)",
        background: "var(--color-bg)",
        border: "1px solid var(--color-divider)",
        padding: "8px 11px",
        borderRadius: "0",
        width: "100%",
        boxSizing: "border-box",
        ...style,
      }}
      {...rest}
    />
  );
}
