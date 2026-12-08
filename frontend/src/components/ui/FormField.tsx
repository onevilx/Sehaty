import React from "react";
import { useTranslation } from "react-i18next";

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
  const { t } = useTranslation();
  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: "5px", ...style }}
    >
      <label
        htmlFor={htmlFor}
        style={{
          fontSize: "var(--field-label-size, 11.5px)",
          fontWeight:
            "var(--field-label-weight, 600)" as React.CSSProperties["fontWeight"],
          textTransform:
            "var(--field-label-case, uppercase)" as React.CSSProperties["textTransform"],
          letterSpacing: "var(--field-label-spacing, 0.06em)",
          color:
            "var(--field-label-color, color-mix(in srgb, var(--color-text) 65%, transparent))",
        }}
      >
        {label}
        {required && <span className="mut"> {t("interface.required")}</span>}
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
        font: "var(--input-font, 400 13.5px var(--font-body))",
        color: "var(--color-text)",
        background: "var(--input-bg, var(--color-bg))",
        border: "1px solid var(--input-border, var(--color-divider))",
        padding: "var(--input-padding, 8px 11px)",
        borderRadius: "var(--input-radius, 0px)",
        minHeight: "var(--input-height, auto)",
        width: "100%",
        boxSizing: "border-box",
        ...style,
      }}
      {...rest}
    />
  );
}

