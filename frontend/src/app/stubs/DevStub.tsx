import React from "react";

interface DevStubProps {
  dev: number;
  page: string;
  specId: string;
  description: string;
}

export function DevStub({ dev, page, specId, description }: DevStubProps) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "16px",
        padding: "80px 40px",
        textAlign: "center",
      }}
    >
      <div
        style={{
          font: "600 10.5px/1.4 ui-monospace, Menlo, monospace",
          padding: "3px 7px",
          background: "color-mix(in srgb, var(--color-text) 11%, transparent)",
          color: "var(--color-text)",
        }}
      >
        Dev {dev} · {specId}
      </div>
      <h2 style={{ margin: 0, fontSize: "24px" }}>{page}</h2>
      <p
        className="mut"
        style={{ margin: 0, fontSize: "14px", maxWidth: "50ch", lineHeight: 1.6 }}
      >
        {description}
      </p>
      <p style={{ fontSize: "12.5px", margin: 0 }}>
        Open{" "}
        <code
          style={{
            background: "var(--color-neutral-300)",
            padding: "2px 6px",
            fontSize: "11px",
          }}
        >
          sehatynewversion.html#{specId}
        </code>{" "}
        in your browser for the full specification.
      </p>
    </div>
  );
}
