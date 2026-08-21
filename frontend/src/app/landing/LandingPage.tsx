import React from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "../../components/ui/LanguageSwitcher";
import { SButton } from "../../components/ui/SButton";
import { SAvatar } from "../../components/ui/SAvatar";

export default function LandingPage() {
  const { t } = useTranslation();

  return (
    <div>
      {/* ── Top bar ── */}
      <div style={{ padding: "0 40px" }}>
        <div style={{ height: "5px", background: "var(--color-text)" }} />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "18px",
            padding: "7px 0",
            fontSize: "11.5px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                width: "19px",
                height: "19px",
                borderRadius: "50%",
                border: "2px solid var(--color-accent)",
                display: "inline-block",
                position: "relative",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  inset: "4px",
                  borderRadius: "50%",
                  background: "var(--color-accent)",
                }}
              />
            </span>
            <b style={{ fontFamily: "var(--font-heading)", fontSize: "15px" }}>Sehaty</b>
          </div>
          <span className="mut">Casablanca · Maârif · open 08:30–18:00</span>
          <nav
            style={{
              marginInlineStart: "auto",
              display: "flex",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <a href="#how" style={{ textDecoration: "none", color: "inherit" }}>How it works</a>
            <a href="#resources" style={{ textDecoration: "none", color: "inherit" }}>Doctors & machines</a>
            <a href="#queue" style={{ textDecoration: "none", color: "inherit" }}>Live queue</a>
            <LanguageSwitcher />
            <Link to="/login" className="btn btn-secondary" style={{
              display: "inline-flex", alignItems: "center", padding: "5px 10px",
              fontSize: "12.5px", border: "1px solid var(--color-text)",
              textDecoration: "none", color: "var(--color-text)", background: "transparent",
            }}>
              Log in
            </Link>
            <Link to="/register" style={{
              display: "inline-flex", alignItems: "center", padding: "5px 10px",
              fontSize: "12.5px", background: "var(--color-accent)", color: "var(--color-bg)",
              textDecoration: "none", border: "1px solid var(--color-accent)",
            }}>
              Create account
            </Link>
          </nav>
        </div>
        <div style={{ height: "1px", background: "var(--color-text)" }} />
      </div>

      {/* ── Hero ── */}
      <div style={{ padding: "44px 40px 30px", maxWidth: "var(--content-max)", margin: "0 auto" }}>
        <div className="k" style={{ marginBottom: "14px" }}>
          Booking · document validation · live queue
        </div>
        <h1
          style={{
            fontSize: "70px",
            lineHeight: 0.98,
            letterSpacing: "-0.035em",
            margin: "0 0 18px",
            maxWidth: "15ch",
            textWrap: "balance",
          }}
        >
          Arrive when it is actually your turn.
        </h1>
        <p
          style={{
            fontSize: "18px",
            lineHeight: 1.5,
            maxWidth: "46ch",
            color: "color-mix(in srgb, var(--color-text) 72%, transparent)",
          }}
        >
          Book a doctor or a machine, get your documents checked <em>before</em> you leave home,
          and watch your place in the queue from your phone. No phone calls. No waiting room roulette.
        </p>
        <div style={{ display: "flex", gap: "10px", marginTop: "24px", alignItems: "center" }}>
          <Link to="/register" style={{ textDecoration: "none" }}>
            <SButton variant="primary" style={{ fontSize: "15px", padding: "11px 18px" }}>
              Book an appointment <i className="ph-duotone ph-arrow-right" />
            </SButton>
          </Link>
          <SButton variant="secondary" style={{ fontSize: "15px", padding: "11px 18px" }}>
            <i className="ph-duotone ph-monitor-play" /> See today's queue
          </SButton>
        </div>

        {/* Live stats */}
        <div style={{ display: "flex", gap: "26px", marginTop: "30px", alignItems: "baseline" }}>
          <div>
            <div className="num" style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "26px", lineHeight: 1 }}>14</div>
            <div className="k" style={{ marginTop: "3px" }}>Waiting now</div>
          </div>
          <div>
            <div className="num" style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "26px", lineHeight: 1 }}>21 min</div>
            <div className="k" style={{ marginTop: "3px" }}>Average wait</div>
          </div>
          <div>
            <div className="num" style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "26px", lineHeight: 1 }}>3</div>
            <div className="k" style={{ marginTop: "3px" }}>Doctors in today</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11.5px" }} className="mut">
            <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: "var(--color-accent)", animation: "pulse 1.6s ease-in-out infinite", flexShrink: 0 }} />
            Live from the clinic
          </div>
        </div>
      </div>

      {/* ── How it works ── */}
      <div id="how" style={{ padding: "10px 40px 34px", maxWidth: "var(--content-max)", margin: "0 auto" }}>
        <div style={{ height: "1px", background: "var(--color-text)", marginBottom: "26px" }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "36px" }}>
          {[
            { n: "01", title: "Book in two minutes", desc: "Choose a doctor or a machine, then an exact slot or a whole morning. Your slot is held for five minutes while you finish." },
            { n: "02", title: "Clear your documents first", desc: "Upload your ID, insurance card or referral letter. Reception checks them in a live chat, so nobody is turned away at the door." },
            { n: "03", title: "Watch the queue, not the wall", desc: "Check in with a QR code and see your position and estimated time update as consultations end." },
          ].map((step) => (
            <div key={step.n}>
              <div style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "34px", lineHeight: 1, color: "var(--color-accent-700)" }}>{step.n}</div>
              <h4 style={{ margin: "8px 0 6px", fontSize: "19px" }}>{step.title}</h4>
              <p className="mut" style={{ fontSize: "13.5px", lineHeight: 1.6, margin: 0 }}>{step.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Available today ── */}
      <div id="resources" style={{ padding: "10px 40px 34px", maxWidth: "var(--content-max)", margin: "0 auto" }}>
        <div style={{ height: "1px", background: "var(--color-text)", marginBottom: "26px" }} />
        <div className="k" style={{ marginBottom: "16px" }}>Available today</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "12px" }}>
          {[
            { initials: "LB", name: "Dr Leila Benomar", spec: "General practitioner", next: "Today, 14:20" },
            { initials: "YN", name: "Dr Youssef Naciri", spec: "General practitioner", next: "Tomorrow, 09:00" },
            { initials: "XR", name: "X-Ray", spec: "Imaging · referral required", next: "Today, 16:40", isIcon: true, icon: "ph-bone" },
            { initials: "EC", name: "ECG", spec: "Cardiac monitoring", next: "Today, 15:10", isIcon: true, icon: "ph-heartbeat" },
          ].map((r) => (
            <div
              key={r.name}
              style={{
                background: "var(--color-surface)",
                padding: "13px 15px",
                display: "flex",
                flexDirection: "column",
                gap: "9px",
              }}
            >
              <SAvatar initials={r.initials} size={38} />
              <div>
                <b style={{ fontSize: "13.5px" }}>{r.name}</b>
                <div className="mut" style={{ fontSize: "11.5px" }}>{r.spec}</div>
              </div>
              <div className="mut" style={{ fontSize: "11.5px" }}>Next available</div>
              <div className="num" style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "17px" }}>{r.next}</div>
              <Link
                to="/register"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "100%",
                  padding: "6px 10px",
                  fontSize: "12px",
                  border: "1px solid var(--color-text)",
                  color: "var(--color-text)",
                  textDecoration: "none",
                  background: "transparent",
                }}
              >
                Book
              </Link>
            </div>
          ))}
        </div>
      </div>

      {/* ── Footer ── */}
      <footer style={{ padding: "24px 40px", maxWidth: "var(--content-max)", margin: "0 auto" }}>
        <div style={{ height: "1px", background: "var(--color-text)", marginBottom: "14px" }} />
        <div style={{ display: "flex", gap: "20px", alignItems: "center", fontSize: "12px" }}>
          <span className="mut">© 2026 Sehaty</span>
          <nav style={{ marginInlineStart: "auto", display: "flex", gap: "18px" }}>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/terms">Terms of Service</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
