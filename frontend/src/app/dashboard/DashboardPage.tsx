import React, { useState, useEffect } from "react";
import { ChevronDown, ChevronUp, ChevronRight, Check } from "lucide-react";
import { AppHeader, useLang, useTheme, F } from "../components/AppHeader";
import type { QueueTicket } from "../components/AppHeader";

// ── Animations ────────────────────────────────────────────────────────────────

const ANIM_CSS = `
@keyframes sehaty-skeleton {
  0%,100% { opacity:.4 } 50% { opacity:.9 }
}
@keyframes sehaty-card-ring {
  0%   { box-shadow: 0 0 0 0 rgba(169,247,206,.6) }
  70%  { box-shadow: 0 0 0 12px rgba(169,247,206,0) }
  100% { box-shadow: 0 0 0 0 rgba(169,247,206,0) }
}
@keyframes sehaty-ticket-pulse {
  0%,100% { opacity:1; transform:scale(1) }
  50%      { opacity:.75; transform:scale(.97) }
}
`;

function injectAnim() {
  if (!document.getElementById("sehaty-dash-anim")) {
    const s = document.createElement("style");
    s.id = "sehaty-dash-anim";
    s.textContent = ANIM_CSS;
    document.head.appendChild(s);
  }
}

// ── Strings ───────────────────────────────────────────────────────────────────

type CardState = "waiting-review" | "in-queue" | "called";
type UiState   = "normal" | "loading" | "empty" | "disconnected";

const D = {
  en: {
    greeting: (h: number) => h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening",
    name: "Sara Benali",
    resource: "Consultation",
    ticketId: "A-014",
    doctor: "Dr. Amina Benali",
    clinic: "Clinique Al Amal",
    pos: (n: number) => `Position ${n}`,
    wait: (n: number) => `~${n} min`,
    underReview:  "Under review",
    inQueue:      "In queue",
    called:       "Called",
    reviewMsg:    "Your file is being reviewed by the doctor. You will be notified when your turn comes.",
    calledMsg:    "The doctor is ready to see you. Please head to the consultation room now.",
    openChat:     "Open chat",
    viewTicket:   "View ticket",
    reconnect:    "Connection lost — tap to reconnect",
    attnHeading:  "Needs attention",
    attnItems:    ["Lab results ready — Clinique Al Amal", "Prescription expires in 3 days"],
    upcomingHeading: "Upcoming",
    confirmed:    "Confirmed",
    pending:      "Pending",
    upcoming: [
      { date: "Mon 28 Jul", time: "10:30", doctor: "Dr. Karim Ouali", type: "Cardiology", status: "confirmed" },
      { date: "Wed 30 Jul", time: "14:00", doctor: "Dr. Nadia Tazi",  type: "Paediatrics", status: "pending"  },
    ],
    pastHeading:  "Past visits",
    showAll:      "Show all",
    bookAgain:    "Book again",
    past: [
      { date: "12 Jul 2025", doctor: "Dr. Amina Benali", type: "General medicine", notes: "Follow-up in 3 weeks" },
      { date: "3 Jun 2025",  doctor: "Dr. Karim Ouali",  type: "Cardiology",       notes: "ECG requested" },
      { date: "14 May 2025", doctor: "Radiology",         type: "Chest X-ray",      notes: "" },
    ],
    booking:   "Book appointment",
    empty:     "No active appointments. Book one to get started.",
    demoLabel: "Demo",
    demoWaiting:  "Under review",
    demoQueue:    "In queue",
    demoCalled:   "Called",
    demoDisconn:  "Disconnected",
    demoLoading:  "Loading",
    demoEmpty:    "Empty",
  },
  fr: {
    greeting: (h: number) => h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir",
    name: "Sara Benali",
    resource: "Consultation",
    ticketId: "A-014",
    doctor: "Dr. Amina Benali",
    clinic: "Clinique Al Amal",
    pos: (n: number) => `Position ${n}`,
    wait: (n: number) => `~${n} min`,
    underReview:  "En cours d'examen",
    inQueue:      "En file",
    called:       "Appelé·e",
    reviewMsg:    "Votre dossier est en cours d'examen par le médecin. Vous serez notifié·e.",
    calledMsg:    "Le médecin est prêt à vous recevoir. Rendez-vous en salle de consultation.",
    openChat:     "Ouvrir le chat",
    viewTicket:   "Voir le ticket",
    reconnect:    "Connexion perdue — appuyez pour reconnecter",
    attnHeading:  "Attention requise",
    attnItems:    ["Résultats de labo prêts — Clinique Al Amal", "Ordonnance expire dans 3 jours"],
    upcomingHeading: "À venir",
    confirmed:    "Confirmé",
    pending:      "En attente",
    upcoming: [
      { date: "Lun 28 Jui", time: "10:30", doctor: "Dr. Karim Ouali", type: "Cardiologie",  status: "confirmed" },
      { date: "Mer 30 Jui", time: "14:00", doctor: "Dr. Nadia Tazi",  type: "Pédiatrie",    status: "pending"   },
    ],
    pastHeading:  "Visites passées",
    showAll:      "Voir tout",
    bookAgain:    "Reprendre rdv",
    past: [
      { date: "12 Jui 2025", doctor: "Dr. Amina Benali", type: "Médecine générale", notes: "Suivi dans 3 semaines" },
      { date: "3 Jui 2025",  doctor: "Dr. Karim Ouali",  type: "Cardiologie",       notes: "ECG demandé" },
      { date: "14 Mai 2025", doctor: "Radiologie",        type: "Radio thoracique",  notes: "" },
    ],
    booking:   "Prendre rendez-vous",
    empty:     "Aucun rendez-vous actif. Réservez-en un pour commencer.",
    demoLabel: "Démo",
    demoWaiting: "En examen",
    demoQueue:   "En file",
    demoCalled:  "Appelé·e",
    demoDisconn: "Déconnecté",
    demoLoading: "Chargement",
    demoEmpty:   "Vide",
  },
  ar: {
    greeting: (h: number) => h < 12 ? "صباح الخير" : h < 18 ? "مساء الخير" : "مساء النور",
    name: "سارة بنعلي",
    resource: "استشارة",
    ticketId: "أ-014",
    doctor: "د. أمينة بنعلي",
    clinic: "عيادة الأمل",
    pos: (n: number) => `الموقع ${n}`,
    wait: (n: number) => `~${n} د`,
    underReview:  "قيد المراجعة",
    inQueue:      "في الطابور",
    called:       "تم الاستدعاء",
    reviewMsg:    "يقوم الطبيب بمراجعة ملفك الآن. سيتم إشعارك عند حلول دورك.",
    calledMsg:    "الطبيب جاهز لاستقبالك. توجه إلى غرفة الاستشارة الآن.",
    openChat:     "فتح المحادثة",
    viewTicket:   "عرض التذكرة",
    reconnect:    "انقطع الاتصال — اضغط لإعادة الاتصال",
    attnHeading:  "يحتاج انتباهاً",
    attnItems:    ["نتائج المختبر جاهزة — عيادة الأمل", "الوصفة تنتهي خلال 3 أيام"],
    upcomingHeading: "القادمة",
    confirmed:    "مؤكد",
    pending:      "معلق",
    upcoming: [
      { date: "الإثنين 28 يول", time: "10:30", doctor: "د. كريم أوعلي", type: "قلبية",   status: "confirmed" },
      { date: "الأربعاء 30 يول", time: "14:00", doctor: "د. نادية الطازي", type: "أطفال", status: "pending"  },
    ],
    pastHeading:  "الزيارات السابقة",
    showAll:      "عرض الكل",
    bookAgain:    "حجز مجدداً",
    past: [
      { date: "12 يول 2025", doctor: "د. أمينة بنعلي", type: "طب عام",        notes: "متابعة بعد 3 أسابيع" },
      { date: "3 يون 2025",  doctor: "د. كريم أوعلي",  type: "قلبية",         notes: "طلب رسم قلب" },
      { date: "14 مايو 2025", doctor: "الأشعة",        type: "أشعة الصدر",     notes: "" },
    ],
    booking:   "حجز موعد",
    empty:     "لا توجد مواعيد نشطة. احجز موعداً للبدء.",
    demoLabel: "عرض",
    demoWaiting: "مراجعة",
    demoQueue:   "طابور",
    demoCalled:  "استدعاء",
    demoDisconn: "انقطاع",
    demoLoading: "تحميل",
    demoEmpty:   "فارغ",
  },
};

// ── Bone / Skeleton ───────────────────────────────────────────────────────────

function Bone({ w = "100%", h = 16, r = 8 }: { w?: string | number; h?: number; r?: number }) {
  return (
    <div style={{
      width: w, height: h, borderRadius: r,
      background: "var(--line)", animation: "sehaty-skeleton 1.4s ease-in-out infinite",
    }} />
  );
}

function SkeletonCard() {
  return (
    <div style={{
      background: "var(--paper)", border: "1px solid var(--line)",
      borderRadius: "var(--radius-card)", padding: "20px", marginBottom: "12px",
      display: "flex", flexDirection: "column", gap: "12px",
    }}>
      <Bone w="40%" h={12} />
      <Bone w="80%" h={20} />
      <Bone w="60%" h={12} />
      <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
        <Bone w="30%" h={36} r={20} />
        <Bone w="30%" h={36} r={20} />
      </div>
    </div>
  );
}

function SkeletonRow() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "14px 0", borderBottom: "1px solid var(--line)" }}>
      <Bone w={36} h={36} r={18} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
        <Bone w="55%" h={13} />
        <Bone w="35%" h={11} />
      </div>
      <Bone w={60} h={24} r={12} />
    </div>
  );
}

// ── ActiveCard ────────────────────────────────────────────────────────────────

function ActiveCard({
  cardState, disconnected, s, dir,
}: {
  cardState: CardState;
  disconnected: boolean;
  s: typeof D["en"];
  dir: "ltr" | "rtl";
}) {
  const isCalled = cardState === "called";
  const isQueue  = cardState === "in-queue";

  const cardStyle: React.CSSProperties = isCalled
    ? {
        background: "#0B3213",
        border: "none",
        borderRadius: "var(--radius-card)",
        padding: "0",
        overflow: "hidden",
        animation: "sehaty-card-ring 2s ease-out infinite",
      }
    : {
        background: "var(--paper)",
        border: "1px solid var(--line)",
        borderRadius: "var(--radius-card)",
        overflow: "hidden",
      };

  // Badge color — text on brand fills always uses --on-brand (#0B3213, frozen)
  const badgeBg   = isCalled ? "#A9F7CE" : isQueue ? "var(--mint-pale)" : "var(--fog)";
  // waiting-review: fog bg → forest text (both semantic, pair fine in both modes)
  // in-queue:       mint-pale bg → on-brand (frozen dark green, always readable on light fill)
  // called:         #A9F7CE bg → #0B3213
  const badgeText = isCalled ? "#0B3213" : isQueue ? "var(--on-brand)" : "var(--forest)";
  const badgeLabel = cardState === "waiting-review" ? s.underReview : cardState === "in-queue" ? s.inQueue : s.called;

  return (
    <div style={cardStyle}>
      {/* Top strip */}
      <div style={{
        background: isCalled ? "transparent" : "var(--mint-pale)",
        padding: "16px 20px 12px",
        display: "flex", flexDirection: "column", gap: "8px",
      }}>
        {/* Badge row */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{
            display: "inline-flex", alignItems: "center", gap: "6px",
            background: badgeBg, color: badgeText,
            fontFamily: F.mono, fontSize: "11px", fontWeight: 700,
            padding: "3px 10px", borderRadius: "var(--radius-pill)",
            letterSpacing: "0.04em",
          }}>
            {isCalled && (
              <span style={{
                width: 8, height: 8, borderRadius: "50%",
                background: "#A9F7CE",
                display: "inline-block",
                animation: "sehaty-ticket-pulse 1.2s ease-in-out infinite",
              }} />
            )}
            {badgeLabel}
          </span>
          <span style={{
            fontFamily: F.mono, fontSize: "11px",
            color: isCalled ? "rgba(255,255,255,0.5)" : "rgba(11,50,19,0.55)",
          }}>
            {s.resource}
          </span>
        </div>

        {/* Ticket number */}
        <div style={{
          fontFamily: F.mono,
          fontSize: isCalled ? "64px" : "52px",
          fontWeight: 900,
          color: isCalled ? "#A9F7CE" : "#0B3213",
          lineHeight: 1,
          letterSpacing: "-0.03em",
          animation: isCalled ? "sehaty-ticket-pulse 1.2s ease-in-out infinite" : undefined,
        }}>
          {s.ticketId}
        </div>

        {/* Position + wait row (in-queue only) — on mint-pale bg, always use --on-brand */}
        {isQueue && (
          <div style={{ display: "flex", gap: "16px" }}>
            <span style={{ fontFamily: F.plex, fontSize: "13px", color: "var(--on-brand)", fontWeight: 600 }}>
              {s.pos(3)}
            </span>
            <span style={{ fontFamily: F.plex, fontSize: "13px", color: "rgba(11,50,19,0.65)" }}>
              {s.wait(36)}
            </span>
          </div>
        )}
      </div>

      {/* Body */}
      <div style={{ padding: "14px 20px 18px", display: "flex", flexDirection: "column", gap: "12px" }}>
        {/* Doctor + clinic */}
        <div>
          <div style={{ fontFamily: F.plex, fontSize: "15px", fontWeight: 700, color: isCalled ? "#DFFBEA" : "var(--forest)", marginBottom: "2px" }}>
            {s.doctor}
          </div>
          <div style={{ fontFamily: F.plex, fontSize: "13px", color: isCalled ? "rgba(223,251,234,0.65)" : "var(--slate)" }}>
            {s.clinic}
          </div>
        </div>

        {/* Message */}
        <p style={{ fontFamily: F.plex, fontSize: "13px", color: isCalled ? "rgba(223,251,234,0.8)" : "var(--slate)", margin: 0, lineHeight: 1.5 }}>
          {isCalled ? s.calledMsg : s.reviewMsg}
        </p>

        {/* Reconnect bar */}
        {disconnected && (
          <div style={{
            background: "color-mix(in srgb, #F5A623 18%, transparent)",
            border: "1px solid #F5A623",
            borderRadius: "8px",
            padding: "10px 14px",
            fontFamily: F.plex, fontSize: "13px", fontWeight: 600,
            color: "#7A4E00",
            cursor: "pointer",
            textAlign: "center",
          }}>
            {s.reconnect}
          </div>
        )}

        {/* Buttons */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" style={{
            flex: 1, minWidth: 0,
            height: "42px",
            background: isCalled ? "#A9F7CE" : "var(--spring)",
            color: "#0B3213",
            border: "none", borderRadius: "var(--radius-pill)",
            fontFamily: F.plex, fontSize: "14px", fontWeight: 700,
            cursor: "pointer", transition: "opacity 150ms",
          }}>
            {s.openChat}
          </button>
          <button type="button" style={{
            flex: 1, minWidth: 0,
            height: "42px",
            background: "none",
            color: isCalled ? "#A9F7CE" : "var(--forest)",
            border: `1.5px solid ${isCalled ? "rgba(169,247,206,0.4)" : "var(--line-strong)"}`,
            borderRadius: "var(--radius-pill)",
            fontFamily: F.plex, fontSize: "14px", fontWeight: 700,
            cursor: "pointer", transition: "opacity 150ms",
          }}>
            {s.viewTicket}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── AttentionCard ─────────────────────────────────────────────────────────────

function AttentionCard({ items, dir }: { items: string[]; dir: "ltr" | "rtl" }) {
  return (
    <div style={{
      background: "color-mix(in srgb, #F5A623 10%, var(--paper))",
      border: "1px solid color-mix(in srgb, #F5A623 35%, transparent)",
      borderRadius: "var(--radius-card)", overflow: "hidden",
    }}>
      {items.map((item, i) => (
        <div key={i} style={{
          display: "flex", alignItems: "center", gap: "12px",
          padding: "14px 16px",
          borderBottom: i < items.length - 1 ? "1px solid color-mix(in srgb, #F5A623 25%, transparent)" : "none",
        }}>
          <span style={{ fontSize: "16px", flexShrink: 0 }}>⚠️</span>
          <span style={{ fontFamily: F.plex, fontSize: "14px", color: "#7A4E00", flex: 1, lineHeight: 1.4 }}>
            {item}
          </span>
          <ChevronRight size={14} style={{ color: "#F5A623", flexShrink: 0, transform: dir === "rtl" ? "scaleX(-1)" : undefined }} />
        </div>
      ))}
    </div>
  );
}

// ── Upcoming ──────────────────────────────────────────────────────────────────

function UpcomingList({
  items, confirmed, pending, dir,
}: {
  items: typeof D["en"]["upcoming"];
  confirmed: string;
  pending: string;
  dir: "ltr" | "rtl";
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      {items.map((item, i) => {
        const isConfirmed = item.status === "confirmed";
        return (
          <div key={i} style={{
            background: "var(--paper)", border: "1px solid var(--line)",
            borderRadius: "var(--radius-card)",
            display: "flex", alignItems: "center", gap: "12px",
            padding: "14px 16px",
          }}>
            {/* Date pill */}
            <div style={{
              background: "var(--mint-pale)",
              borderRadius: "8px",
              padding: "6px 10px",
              textAlign: "center",
              flexShrink: 0, minWidth: "52px",
            }}>
              <div style={{ fontFamily: F.mono, fontSize: "10px", fontWeight: 700, color: "#0B3213", letterSpacing: "0.04em" }}>
                {item.date.split(" ")[0]}
              </div>
              <div style={{ fontFamily: F.mono, fontSize: "15px", fontWeight: 900, color: "#0B3213", lineHeight: 1 }}>
                {item.date.split(" ")[1]}
              </div>
              <div style={{ fontFamily: F.mono, fontSize: "10px", color: "#0B3213", opacity: 0.7 }}>
                {item.time}
              </div>
            </div>

            {/* Info */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: F.plex, fontSize: "14px", fontWeight: 700, color: "var(--forest)", marginBottom: "2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {item.doctor}
              </div>
              <div style={{ fontFamily: F.plex, fontSize: "12px", color: "var(--slate)" }}>
                {item.type}
              </div>
            </div>

            {/* Status + chevron */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px", flexShrink: 0 }}>
              <span style={{
                fontFamily: F.mono, fontSize: "10px", fontWeight: 700,
                color: isConfirmed ? "var(--spring)" : "var(--slate)",
                letterSpacing: "0.04em",
              }}>
                {isConfirmed ? (
                  <span style={{ display: "flex", alignItems: "center", gap: "3px" }}>
                    <Check size={10} /> {confirmed}
                  </span>
                ) : pending}
              </span>
              <ChevronRight size={14} style={{ color: "var(--slate)", transform: dir === "rtl" ? "scaleX(-1)" : undefined }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── PastVisits ────────────────────────────────────────────────────────────────

function PastVisits({
  items, heading, showAll, bookAgain, dir,
}: {
  items: typeof D["en"]["past"];
  heading: string;
  showAll: string;
  bookAgain: string;
  dir: "ltr" | "rtl";
}) {
  const [open, setOpen] = useState(false);
  const visible = open ? items : items.slice(0, 1);

  return (
    <div style={{ background: "var(--paper)", border: "1px solid var(--line)", borderRadius: "var(--radius-card)", overflow: "hidden" }}>
      {/* Header row */}
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        style={{
          width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "14px 16px", background: "none", border: "none", cursor: "pointer",
          borderBottom: "1px solid var(--line)",
        }}
      >
        <span style={{ fontFamily: F.plex, fontSize: "13px", fontWeight: 700, color: "var(--forest)" }}>
          {heading}
        </span>
        {open ? <ChevronUp size={14} style={{ color: "var(--slate)" }} /> : <ChevronDown size={14} style={{ color: "var(--slate)" }} />}
      </button>

      {/* Rows */}
      {visible.map((item, i) => (
        <div key={i} style={{
          display: "flex", alignItems: "center", gap: "12px",
          padding: "12px 16px",
          borderBottom: i < visible.length - 1 ? "1px solid var(--line)" : "none",
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: F.plex, fontSize: "13px", fontWeight: 700, color: "var(--forest)", marginBottom: "1px" }}>
              {item.doctor}
            </div>
            <div style={{ fontFamily: F.plex, fontSize: "12px", color: "var(--slate)", marginBottom: item.notes ? "2px" : 0 }}>
              {item.type} · {item.date}
            </div>
            {item.notes && (
              <div style={{ fontFamily: F.plex, fontSize: "12px", color: "var(--slate)", fontStyle: "italic", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {item.notes}
              </div>
            )}
          </div>
          <button type="button" style={{
            flexShrink: 0,
            height: "32px", padding: "0 12px",
            background: "var(--fog)", border: "1px solid var(--line)",
            borderRadius: "var(--radius-pill)",
            fontFamily: F.plex, fontSize: "12px", fontWeight: 600,
            color: "var(--forest)", cursor: "pointer",
          }}>
            {bookAgain}
          </button>
        </div>
      ))}

      {/* Show all toggle */}
      {items.length > 1 && (
        <button type="button" onClick={() => setOpen(v => !v)} style={{
          width: "100%", padding: "10px 16px", background: "none",
          border: "none", borderTop: "1px solid var(--line)", cursor: "pointer",
          fontFamily: F.plex, fontSize: "12px", fontWeight: 600,
          color: "var(--slate)", textAlign: "center",
        }}>
          {open ? "↑" : showAll}
        </button>
      )}
    </div>
  );
}

// ── DashboardPage ─────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { lang, setLang } = useLang();
  const { theme, toggle: toggleTheme } = useTheme();
  const [textScale, setTextScale] = useState(1);
  const [cardState, setCardState] = useState<CardState>("waiting-review");
  const [uiState, setUiState] = useState<UiState>("normal");
  const [disconnected, setDisconnected] = useState(false);

  useEffect(() => { injectAnim(); }, []);

  const dir = lang === "ar" ? "rtl" : "ltr";
  const s = D[lang];
  const hour = new Date().getHours();

  const queueTicket: QueueTicket | null =
    uiState === "normal" && (cardState === "in-queue" || cardState === "called")
      ? { id: s.ticketId, position: 3, waitMin: 36 }
      : null;

  const fontSize = [14, 15, 16][textScale] ?? 15;

  return (
    <div dir={dir} style={{ minHeight: "100vh", background: "var(--paper)", fontSize }}>
      <AppHeader
        lang={lang} setLang={setLang}
        dir={dir} theme={theme} toggleTheme={toggleTheme}
        textScale={textScale} setTextScale={setTextScale}
        queueTicket={queueTicket}
        notificationCount={2}
        patientInitials="SB"
      />

      <main style={{ maxWidth: "560px", margin: "0 auto", padding: "20px 16px 120px" }}>

        {/* Demo toolbar */}
        <div style={{
          marginBottom: "20px",
          background: "var(--fog)", border: "1px dashed var(--line-strong)",
          borderRadius: "10px", padding: "10px 12px",
          display: "flex", flexDirection: "column", gap: "8px",
        }}>
          <div style={{ fontFamily: F.mono, fontSize: "10px", fontWeight: 700, color: "var(--slate)", letterSpacing: "0.06em" }}>
            {s.demoLabel}
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {(["normal","loading","empty"] as UiState[]).map(st => (
              <button key={st} type="button"
                onClick={() => setUiState(st)}
                style={{
                  height: "28px", padding: "0 10px",
                  borderRadius: "var(--radius-pill)",
                  background: uiState === st ? "var(--spring)" : "var(--paper)",
                  border: `1px solid ${uiState === st ? "var(--spring)" : "var(--line)"}`,
                  color: uiState === st ? "#0B3213" : "var(--slate)",
                  fontFamily: F.mono, fontSize: "11px", fontWeight: 700,
                  cursor: "pointer",
                }}>
                {st === "normal" ? "Normal" : st === "loading" ? s.demoLoading : s.demoEmpty}
              </button>
            ))}
          </div>
          {uiState === "normal" && (
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {(["waiting-review","in-queue","called"] as CardState[]).map(cs => (
                <button key={cs} type="button"
                  onClick={() => setCardState(cs)}
                  style={{
                    height: "28px", padding: "0 10px",
                    borderRadius: "var(--radius-pill)",
                    background: cardState === cs ? "#0B3213" : "var(--paper)",
                    border: `1px solid ${cardState === cs ? "#0B3213" : "var(--line)"}`,
                    color: cardState === cs ? "#A9F7CE" : "var(--slate)",
                    fontFamily: F.mono, fontSize: "11px", fontWeight: 700,
                    cursor: "pointer",
                  }}>
                  {cs === "waiting-review" ? s.demoWaiting : cs === "in-queue" ? s.demoQueue : s.demoCalled}
                </button>
              ))}
              <button type="button"
                onClick={() => setDisconnected(v => !v)}
                style={{
                  height: "28px", padding: "0 10px",
                  borderRadius: "var(--radius-pill)",
                  background: disconnected ? "#F5A623" : "var(--paper)",
                  border: `1px solid ${disconnected ? "#F5A623" : "var(--line)"}`,
                  color: disconnected ? "#fff" : "var(--slate)",
                  fontFamily: F.mono, fontSize: "11px", fontWeight: 700,
                  cursor: "pointer",
                }}>
                {s.demoDisconn}
              </button>
            </div>
          )}
        </div>

        {/* Loading state */}
        {uiState === "loading" && (
          <>
            <SkeletonCard />
            <div style={{ marginTop: "20px", display: "flex", flexDirection: "column", gap: "0" }}>
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </div>
          </>
        )}

        {/* Empty state */}
        {uiState === "empty" && (
          <div style={{
            display: "flex", flexDirection: "column", alignItems: "center",
            gap: "16px", paddingTop: "48px", textAlign: "center",
          }}>
            <div style={{ fontSize: "48px" }}>📋</div>
            <p style={{ fontFamily: F.plex, fontSize: "15px", color: "var(--slate)", margin: 0, maxWidth: "280px", lineHeight: 1.5 }}>
              {s.empty}
            </p>
            <button type="button" style={{
              height: "44px", padding: "0 24px",
              background: "var(--spring)", border: "none",
              borderRadius: "var(--radius-pill)",
              fontFamily: F.plex, fontSize: "15px", fontWeight: 700,
              color: "#0B3213", cursor: "pointer",
            }}>
              {s.booking}
            </button>
          </div>
        )}

        {/* Normal state */}
        {uiState === "normal" && (
          <>
            {/* Greeting */}
            <div style={{ marginBottom: "20px" }}>
              <div style={{ fontFamily: F.tajawal ?? F.plex, fontSize: "22px", fontWeight: 800, color: "var(--forest)", lineHeight: 1.2 }}>
                {s.greeting(hour)}, {s.name.split(" ")[0]}
              </div>
              <div style={{ fontFamily: F.plex, fontSize: "13px", color: "var(--slate)", marginTop: "4px" }}>
                {new Date().toLocaleDateString(lang === "ar" ? "ar-MA" : lang === "fr" ? "fr-MA" : "en-GB", {
                  weekday: "long", day: "numeric", month: "long",
                })}
              </div>
            </div>

            {/* Active card */}
            <div style={{ marginBottom: "20px" }}>
              <ActiveCard cardState={cardState} disconnected={disconnected} s={s} dir={dir} />
            </div>

            {/* Needs attention */}
            <div style={{ marginBottom: "20px" }}>
              <div style={{ fontFamily: F.plex, fontSize: "12px", fontWeight: 700, color: "var(--slate)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "8px" }}>
                {s.attnHeading}
              </div>
              <AttentionCard items={s.attnItems} dir={dir} />
            </div>

            {/* Upcoming */}
            <div style={{ marginBottom: "20px" }}>
              <div style={{ fontFamily: F.plex, fontSize: "12px", fontWeight: 700, color: "var(--slate)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "8px" }}>
                {s.upcomingHeading}
              </div>
              <UpcomingList items={s.upcoming} confirmed={s.confirmed} pending={s.pending} dir={dir} />
            </div>

            {/* Past visits */}
            <div style={{ marginBottom: "20px" }}>
              <PastVisits items={s.past} heading={s.pastHeading} showAll={s.showAll} bookAgain={s.bookAgain} dir={dir} />
            </div>
          </>
        )}
      </main>

      {/* Sticky bottom bar */}
      <div style={{
        position: "fixed", bottom: 0,
        left: "50%", transform: "translateX(-50%)",
        width: "100%", maxWidth: "560px",
        background: "var(--paper)",
        borderTop: "1px solid var(--line)",
        padding: "12px 16px",
        paddingBottom: "max(12px, env(safe-area-inset-bottom))",
        display: "flex", gap: "10px",
        zIndex: 100,
      }}>
        <button type="button" style={{
          flex: 1, height: "48px",
          background: "var(--spring)", border: "none",
          borderRadius: "var(--radius-pill)",
          fontFamily: F.plex, fontSize: "15px", fontWeight: 700,
          color: "#0B3213", cursor: "pointer",
        }}>
          {s.booking}
        </button>
        <a href="/search" style={{
          height: "48px", padding: "0 20px",
          background: "var(--fog)", border: "1px solid var(--line)",
          borderRadius: "var(--radius-pill)",
          fontFamily: F.plex, fontSize: "15px", fontWeight: 600,
          color: "var(--forest)", cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
          textDecoration: "none",
        }}>
          Search
        </a>
      </div>
    </div>
  );
}
