import React, { useState, useEffect, useRef, useCallback } from "react";
import { Bell, Sun, Moon, ChevronDown, Check } from "lucide-react";

// ── Shared types & constants ──────────────────────────────────────────────────

export type Lang = "en" | "fr" | "ar";

export const LANG_OPTS: Array<{ code: Lang; native: string; label: string; script: string }> = [
  { code: "en", native: "EN", label: "English",  script: "Latin"  },
  { code: "fr", native: "FR", label: "Français", script: "Latin"  },
  { code: "ar", native: "ع",  label: "العربية",  script: "Arabic" },
];

export const F = {
  plex:    "'IBM Plex Sans Arabic', sans-serif",
  mono:    "'IBM Plex Mono', monospace",
  tajawal: "'Tajawal', sans-serif",
  readex:  "'Readex Pro', sans-serif",
} as const;

// ── useTheme hook — exported for use in every page ────────────────────────────

export function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    typeof document !== "undefined"
      ? ((document.documentElement.getAttribute("data-theme") ?? "light") as "light" | "dark")
      : "light"
  );
  const toggle = useCallback(() => {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    setTheme(next);
  }, [theme]);
  return { theme, toggle };
}

// ── useLang hook — persists to localStorage ───────────────────────────────────

export function useLang() {
  const [lang, setLangState] = useState<Lang>(() => {
    if (typeof localStorage !== "undefined") {
      const stored = localStorage.getItem("sehaty-lang") as Lang | null;
      if (stored && ["en", "fr", "ar"].includes(stored)) return stored;
    }
    if (typeof navigator !== "undefined") {
      const c = navigator.language.slice(0, 2).toLowerCase();
      if (c === "fr") return "fr";
      if (c === "ar") return "ar";
    }
    return "en";
  });
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem("sehaty-lang", l);
    setLangState(l);
  }, []);
  return { lang, setLang };
}

// ── Lang dropdown — pill + dropdown card ──────────────────────────────────────

interface LangDropdownProps {
  lang: Lang;
  setLang: (l: Lang) => void;
}

function LangDropdown({ lang, setLang }: LangDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOut = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onOut);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOut);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = LANG_OPTS.find(o => o.code === lang)!;

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select language"
        style={{
          display: "flex", alignItems: "center", gap: "4px",
          fontFamily: F.mono, fontSize: "11px", fontWeight: 700, letterSpacing: "0.06em",
          color: "var(--forest)", background: "var(--fog)",
          border: "1px solid var(--line)", borderRadius: "var(--radius-pill)",
          padding: "0 8px 0 10px", height: "32px", minHeight: "44px",
          cursor: "pointer", transition: "border-color 150ms",
        }}
        onMouseEnter={e => (e.currentTarget.style.borderColor = "var(--line-strong)")}
        onMouseLeave={e => (e.currentTarget.style.borderColor = "var(--line)")}
      >
        {current.native}
        <ChevronDown size={10} aria-hidden="true" style={{ opacity: 0.6, flexShrink: 0 }} />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Language"
          style={{
            position: "absolute", top: "calc(100% + 8px)", insetInlineEnd: 0,
            background: "var(--paper)", borderRadius: "var(--radius-card)",
            border: "1px solid var(--line)",
            boxShadow: "0 8px 32px color-mix(in srgb, var(--forest) 12%, transparent)",
            zIndex: 300, minWidth: "164px", overflow: "hidden",
          }}
        >
          {LANG_OPTS.map(({ code, label, script }, i) => {
            const active = lang === code;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => { setLang(code); setOpen(false); }}
                style={{
                  width: "100%", height: "48px",
                  display: "flex", alignItems: "center",
                  paddingInline: "var(--space-4)", gap: "var(--space-3)",
                  background: active ? "var(--fog)" : "none", border: "none",
                  borderBottom: i < LANG_OPTS.length - 1 ? "1px solid var(--line)" : "none",
                  cursor: "pointer", textAlign: "start",
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: code === "ar" ? F.tajawal : F.plex, fontSize: "14px", fontWeight: 600, color: "var(--forest)", lineHeight: 1.2 }}>
                    {label}
                  </div>
                  <div style={{ fontFamily: F.mono, fontSize: "10px", color: "var(--slate)", marginTop: "2px", letterSpacing: "0.04em" }}>
                    {script}
                  </div>
                </div>
                {active && <Check size={13} aria-hidden="true" style={{ color: "var(--spring)", flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── AppHeader ─────────────────────────────────────────────────────────────────

export interface QueueTicket {
  id: string;
  position: number;
  waitMin: number;
}

interface AppHeaderProps {
  lang: Lang;
  setLang: (l: Lang) => void;
  dir: "ltr" | "rtl";
  theme: "light" | "dark";
  toggleTheme: () => void;
  textScale: number;
  setTextScale: (n: number) => void;
  queueTicket?: QueueTicket | null;
  notificationCount?: number;
  patientInitials?: string;
}

const QUEUE_LABEL: Record<Lang, (t: QueueTicket) => string> = {
  en: ({ id, position, waitMin }) => `${id} · position ${position} · ~${waitMin} min`,
  fr: ({ id, position, waitMin }) => `${id} · position ${position} · ~${waitMin} min`,
  ar: ({ id, position, waitMin }) => `${id} · الموقع ${position} · ~${waitMin} د`,
};

export function AppHeader({
  lang, setLang, dir, theme, toggleTheme,
  textScale, setTextScale,
  queueTicket, notificationCount = 0,
  patientInitials = "SB",
}: AppHeaderProps) {
  const queueLabel = queueTicket ? QUEUE_LABEL[lang](queueTicket) : "";

  return (
    <header style={{
      position: "sticky", top: 0, zIndex: 200,
      background: "var(--paper)",
      borderBottom: "1px solid var(--line)",
    }}>
      {/* Main control row */}
      <div style={{
        display: "flex", alignItems: "center",
        justifyContent: "space-between",
        padding: "0 16px", height: "56px", gap: "8px",
      }}>
        {/* Logo */}
        <a
          href="/dashboard"
          style={{
            fontFamily: F.tajawal, fontSize: "22px", fontWeight: 900,
            color: "var(--forest)", textDecoration: "none",
            letterSpacing: "-0.02em", lineHeight: 1, flexShrink: 0,
          }}
        >
          Sehaty
        </a>

        {/* Right-side controls — same logical-property trick as auth page */}
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>

          {/* Bell */}
          <div style={{ position: "relative" }}>
            <button
              type="button"
              aria-label="Notifications"
              style={{
                width: "36px", height: "36px", minHeight: "44px",
                display: "flex", alignItems: "center", justifyContent: "center",
                background: "none", border: "none", cursor: "pointer",
                color: "var(--slate)", borderRadius: "var(--radius-pill)",
                transition: "color 150ms",
              }}
              onMouseEnter={e => (e.currentTarget.style.color = "var(--forest)")}
              onMouseLeave={e => (e.currentTarget.style.color = "var(--slate)")}
            >
              <Bell size={19} />
            </button>
            {notificationCount > 0 && (
              <span
                aria-label={`${notificationCount} unread notifications`}
                style={{
                  position: "absolute", top: "6px", insetInlineEnd: "2px",
                  background: "var(--coral-ink)", color: "#fff",
                  fontFamily: F.mono, fontSize: "9px", fontWeight: 700,
                  borderRadius: "999px", padding: "0 3px",
                  minWidth: "15px", height: "15px",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  lineHeight: 1, pointerEvents: "none",
                  border: "1.5px solid var(--paper)",
                }}
              >
                {notificationCount > 9 ? "9+" : notificationCount}
              </span>
            )}
          </div>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            style={{
              width: "32px", height: "32px", minHeight: "44px",
              display: "flex", alignItems: "center", justifyContent: "center",
              background: "none", border: "1px solid var(--line)",
              borderRadius: "var(--radius-pill)", cursor: "pointer",
              color: "var(--slate)", transition: "all 150ms",
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = "var(--forest)"; (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--line-strong)"; }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = "var(--slate)"; (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--line)"; }}
          >
            {theme === "light" ? <Moon size={13} /> : <Sun size={13} />}
          </button>

          {/* Lang dropdown */}
          <LangDropdown lang={lang} setLang={setLang} />

          {/* Text-size A−  A+ */}
          <div style={{
            display: "flex",
            border: "1px solid var(--line)", borderRadius: "var(--radius-pill)",
            overflow: "hidden",
          }}>
            {(["A−", "A+"] as const).map((lbl) => (
              <button
                key={lbl}
                type="button"
                aria-label={lbl === "A−" ? "Decrease text size" : "Increase text size"}
                onClick={() => lbl === "A−"
                  ? setTextScale(Math.max(0, textScale - 1))
                  : setTextScale(Math.min(2, textScale + 1))
                }
                disabled={lbl === "A−" ? textScale === 0 : textScale === 2}
                style={{
                  height: "32px", minHeight: "44px", padding: "0 8px",
                  background: "none", border: "none",
                  borderRight: lbl === "A−" ? "1px solid var(--line)" : "none",
                  fontFamily: F.mono, fontSize: "11px", fontWeight: 700,
                  color: "var(--slate)", cursor: "pointer",
                  transition: "color 150ms",
                  opacity: (lbl === "A−" && textScale === 0) || (lbl === "A+" && textScale === 2) ? 0.35 : 1,
                }}
                onMouseEnter={e => (e.currentTarget.style.color = "var(--forest)")}
                onMouseLeave={e => (e.currentTarget.style.color = "var(--slate)")}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Avatar */}
          <button
            type="button"
            aria-label="My profile"
            style={{
              width: "34px", height: "34px",
              borderRadius: "50%",
              background: "var(--mint-pale)",
              border: "2px solid var(--spring)",
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer",
              fontFamily: F.mono, fontSize: "10px", fontWeight: 700,
              color: "var(--forest)",
              letterSpacing: "0.04em", flexShrink: 0,
              transition: "border-color 150ms",
            }}
            onMouseEnter={e => (e.currentTarget.style.borderColor = "color-mix(in srgb, var(--spring) 70%, var(--forest))")}
            onMouseLeave={e => (e.currentTarget.style.borderColor = "var(--spring)")}
          >
            {patientInitials}
          </button>
        </div>
      </div>

      {/* Queue pill — shown on every page when patient is in a queue */}
      {queueTicket && (
        <div style={{ padding: "0 16px 10px" }}>
          <div style={{
            background: "var(--spring)",
            borderRadius: "var(--radius-pill)",
            padding: "7px 16px",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: F.mono, fontSize: "13px", fontWeight: 700,
            color: "var(--on-brand)",
            letterSpacing: "0.03em",
            userSelect: "none",
          }}>
            {queueLabel}
          </div>
        </div>
      )}
    </header>
  );
}
