import React from "react";

export type TicketVariant = "waiting" | "in-queue" | "called";
export type TicketSize   = "card" | "board";

export interface TicketProps {
  variant:      TicketVariant;
  resourceName: string;
  ticketNumber: string;
  position?:    number;
  waitMinutes?: number;

  size?: TicketSize;

  room?: string;
}

const LABEL_STYLE: React.CSSProperties = {
  fontFamily:    "'IBM Plex Sans Arabic', sans-serif",
  fontSize:      "13px",
  lineHeight:    "16px",
  fontWeight:    600,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
};

const DATA_DEFAULT: React.CSSProperties = {
  fontFamily:        "'IBM Plex Mono', monospace",
  fontSize:          "17px",
  lineHeight:        "24px",
  fontWeight:        400,
  fontVariantNumeric: "tabular-nums",
};

function PerforationLine({ called }: { called: boolean }) {
  const dash = called ? "var(--spring)" : "var(--line-strong)";
  const gradients = [
    "radial-gradient(circle 12px at 0 50%, transparent 12px, black 12px)",
    "radial-gradient(circle 12px at 100% 50%, transparent 12px, black 12px)",
  ].join(", ");

  return (
    <div
      aria-hidden="true"
      style={{
        height:             "24px",
        marginInline:       "-1px",
        backgroundImage:    `repeating-linear-gradient(
          to right,
          ${dash} 0px, ${dash} 5px,
          transparent 5px, transparent 11px
        )`,
        backgroundPosition: "center",
        backgroundSize:     "calc(100% - 28px) 1px",
        backgroundRepeat:   "no-repeat",
        maskImage:          gradients,
        WebkitMaskImage:    gradients,
        maskComposite:      "intersect",
        WebkitMaskComposite: "source-in",
      }}
    />
  );
}

function DataColumn({
  heading,
  value,
  called,
}: {
  heading: string;
  value:   string;
  called:  boolean;
}) {
  return (
    <div className="flex flex-col gap-[var(--space-1)]">
      <p className={called ? "text-spring/70" : "text-slate"} style={LABEL_STYLE}>
        {heading}
      </p>
      <p className={called ? "text-paper" : "text-forest"} style={DATA_DEFAULT}>
        {value}
      </p>
    </div>
  );
}

function QRPlaceholder({ called }: { called: boolean }) {
  return (
    <div
      role="img"
      aria-label="QR code placeholder"
      className={[
        "size-16 rounded-[var(--radius-card)] border-2 border-dashed",
        "flex items-center justify-center",
        called ? "border-spring/30" : "border-line-strong",
      ].join(" ")}
    >
      <span
        className={called ? "text-spring/50" : "text-slate"}
        style={{ ...LABEL_STYLE, letterSpacing: "0.1em" }}
      >
        QR
      </span>
    </div>
  );
}

export function Ticket({
  variant,
  resourceName,
  ticketNumber,
  position,
  waitMinutes,
  size = "card",
  room,
}: TicketProps) {
  const called  = variant === "called";
  const waiting = variant === "waiting";

  const numberSize = size === "board"
    ? "var(--font-size-data-board)"
    : "var(--font-size-data-card)";

  const positionValue = waiting || position   == null ? "—" : String(position);
  const waitValue     = waiting || waitMinutes == null ? "—" : `${waitMinutes} min`;

  return (
    <article
      className={[
        "rounded-[var(--radius-card)] border w-full",
        called
          ? "bg-forest text-paper ticket-called"
          : "bg-paper border-line text-forest",
      ].join(" ")}
      style={{

        containerType: "inline-size",
        boxShadow:     "0 8px 32px color-mix(in srgb, var(--forest) 6%, transparent)",

        borderColor: called
          ? "color-mix(in srgb, var(--spring) 30%, transparent)"
          : undefined,

        minInlineSize: "260px",
        flexShrink:    0,
      }}
    >
      {                    }
      <div className="p-[var(--space-6)] flex flex-col gap-[var(--space-2)]">
        <p className={called ? "text-spring" : "text-slate"} style={LABEL_STYLE}>
          {resourceName}
        </p>
        <p
          className={called ? "text-spring" : "text-forest"}
          style={{
            fontFamily:        "'IBM Plex Mono', monospace",
            fontSize:          numberSize,
            lineHeight:        "1",
            fontWeight:        600,
            fontVariantNumeric: "tabular-nums",

          }}
        >
          {ticketNumber}
        </p>
      </div>

      <PerforationLine called={called} />

      {                       }
      <div className="p-[var(--space-6)] flex flex-col gap-[var(--space-4)]">
        {called ? (

          <p
            className="text-spring"
            style={{
              fontFamily: "'Readex Pro', sans-serif",
              fontSize:   "20px",
              lineHeight: "26px",
              fontWeight: 600,
            }}
          >
            Go to room {room ?? "—"}
          </p>
        ) : (

          <div className="flex gap-[var(--space-8)]">
            <DataColumn heading="Position" value={positionValue} called={false} />
            <DataColumn heading="Wait"     value={waitValue}     called={false} />
          </div>
        )}

        <QRPlaceholder called={called} />
      </div>
    </article>
  );
}

