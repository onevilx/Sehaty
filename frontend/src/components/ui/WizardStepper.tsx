import React from "react";

interface Step {
  label: string;
  status: "done" | "current" | "upcoming";
}

interface WizardStepperProps {
  steps: Step[];
  style?: React.CSSProperties;
}

export function WizardStepper({ steps, style }: WizardStepperProps) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "7px", ...style }}>
      {steps.map((step, i) => (
        <React.Fragment key={i}>
          {i > 0 && (
            <div
              style={{
                width: "26px",
                height: "1px",
                background: "color-mix(in srgb, var(--color-text) 20%, transparent)",
              }}
            />
          )}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "7px",
              fontSize: "12.5px",
              color:
                step.status === "current"
                  ? "var(--color-text)"
                  : "color-mix(in srgb, var(--color-text) 55%, transparent)",
              fontWeight: step.status === "current" ? 600 : 400,
              whiteSpace: "nowrap",
            }}
          >
            <div
              style={{
                width: "21px",
                height: "21px",
                borderRadius: "50%",
                display: "grid",
                placeItems: "center",
                fontSize: "11px",
                fontWeight: 600,
                flexShrink: 0,
                background:
                  step.status === "current"
                    ? "var(--color-accent)"
                    : step.status === "done"
                    ? "var(--color-accent-200)"
                    : "color-mix(in srgb, var(--color-text) 10%, transparent)",
                color:
                  step.status === "current"
                    ? "#fff"
                    : step.status === "done"
                    ? "var(--color-accent-800)"
                    : undefined,
              }}
            >
              {step.status === "done" ? "✓" : i + 1}
            </div>
            {step.label}
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}

