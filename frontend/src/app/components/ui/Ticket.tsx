import React from "react";

export type TicketVariant = "waiting" | "in-queue" | "called";
export type TicketSize   = "card" | "board";

export interface TicketProps {
  variant:      TicketVariant;
  resourceName: string;
  ticketNumber: string;
  position?:    number;
  waitMinutes?: number;
  /**
   * "card"  (default) — uses --font-size-data-card: clamp(2rem, 26cqw, 4.5rem).
   *   Container-relative; the number never overflows the card at any viewport width.
   * "board" — uses --font-size-data-xl: clamp(3.5rem, 16vw, 10rem).
   *   Viewport-relative; designed for kiosks and wall boards where the viewport IS
   *   the component.
   */
  size?: TicketSize;
  /**
   * Shown only in the "called" variant — replaces position/wait columns.
   * Pass the room identifier (e.g. "2", "3B", "Salle 4"). The component
   * renders "Go to room {room}".
   */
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

/*
 * PerforationLine — CSS mask for genuine transparency.
 *
 * Two radial-gradient layers composited with "intersect" / "-webkit source-in":
 *   Layer 1: transparent inside 12 px circle at inline-start edge, opaque outside.
 *   Layer 2: transparent inside 12 px circle at inline-end  edge, opaque outside.
 *   Result:  opaque everywhere EXCEPT the two semicircular notches.
 *
 * marginInline: '-1px' (logical) makes the strip overlap the card border so the
 * circles cut into it, not just the padding area. The card has no overflow:hidden.
 * Whatever sits behind the ticket — paper, fog, mint-pale, or forest — shows through.
 */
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
        /*
         * container-type enables cqw units inside the card.
         * --font-size-data-card uses 26cqw so the number scales with
         * the card's inline size, never its viewport width.
         */
        containerType: "inline-size",
        boxShadow:     "0 8px 32px color-mix(in srgb, var(--forest) 6%, transparent)",
        /*
         * Called: 1px spring border at 30 % opacity so the card edge is
         * visible on a forest wall board. Not paper-filled — genuine contrast.
         */
        borderColor: called
          ? "color-mix(in srgb, var(--spring) 30%, transparent)"
          : undefined,
        /* Prevents collapse in flex parents; gives container query a real width */
        minInlineSize: "260px",
        flexShrink:    0,
      }}
    >
      {/* ── Top half ── */}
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
            /* Western digits 0-9 enforced here; never Arabic-Indic */
          }}
        >
          {ticketNumber}
        </p>
      </div>

      <PerforationLine called={called} />

      {/* ── Bottom half ── */}
      <div className="p-[var(--space-6)] flex flex-col gap-[var(--space-4)]">
        {called ? (
          /*
           * Called: position and wait are irrelevant — show the single action.
           * "Go to room {room}" is the only information that matters at this moment.
           */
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
          /* Waiting / in-queue: show position + wait columns */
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
