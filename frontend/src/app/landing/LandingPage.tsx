import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  ClipboardList,
  FileText,
} from "lucide-react";
import { LanguageSwitcher } from "../../components/ui/LanguageSwitcher";
import { SButtonLink } from "../../components/ui/SButton";
import logoEn from "../../assets/brand/sehaty-logo-en-dark.svg";
import logoAr from "../../assets/brand/sehaty-logo-ar-dark.svg";
import "../../styles/landing.css";

export default function LandingPage() {
  const { t, i18n } = useTranslation();
  const arabic = i18n.dir() === "rtl";
  const steps = [
    { key: "book", Icon: CalendarDays },
    { key: "prepare", Icon: FileText },
    { key: "visit", Icon: ClipboardList },
  ] as const;
  return (
    <div className="landing-theme">
      <a className="landing-skip" href="#main">
        {t("landing.skip")}
      </a>
      <header className="landing-header">
        <div className="landing-container landing-nav">
          <Link to="/" aria-label={t("app.name")}>
            <img
              src={arabic ? logoAr : logoEn}
              alt=""
              width={arabic ? 131 : 159}
              height={54}
            />
          </Link>
          <nav
            aria-label={t("landing.navigation")}
            className="landing-nav-links"
          >
            <a href="#how">{t("landing.how")}</a>
            <a href="#connected">{t("landing.connected")}</a>
          </nav>
          <div className="landing-nav-actions">
            <LanguageSwitcher />
            <SButtonLink to="/login" variant="secondary">
              {t("landing.login")}
            </SButtonLink>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <section className="landing-hero">
          <div className="landing-container landing-hero-grid">
            <div>
              <p className="landing-eyebrow">{t("landing.eyebrow")}</p>
              <h1>{t("landing.hero")}</h1>
              <p className="landing-intro">{t("landing.subtitle")}</p>
              <div className="landing-actions">
                <SButtonLink
                  to="/register"
                  icon={<ArrowUpRight size={18} aria-hidden="true" />}
                >
                  {t("landing.create")}
                </SButtonLink>
                <a href="#how" className="landing-text-link">
                  {t("landing.discover")} <span aria-hidden="true">↓</span>
                </a>
              </div>
              <p className="landing-hero-note">{t("landing.accountNote")}</p>
            </div>
            <aside className="landing-journey" aria-labelledby="journey-title">
              <div className="landing-journey-heading">
                <span className="landing-symbol">
                  <CalendarDays size={26} aria-hidden="true" />
                </span>
                <div>
                  <p className="landing-eyebrow">{t("landing.journeyLabel")}</p>
                  <h2 id="journey-title">{t("landing.journeyTitle")}</h2>
                </div>
              </div>
              <ol>
                {steps.map(({ key, Icon }, index) => (
                  <li key={key}>
                    <span className="landing-step-icon">
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <div>
                      <span className="landing-step-number">0{index + 1}</span>
                      <h3>{t(`landing.steps.${key}.title`)}</h3>
                      <p>{t(`landing.steps.${key}.short`)}</p>
                    </div>
                    <Check
                      size={16}
                      className="landing-check"
                      aria-hidden="true"
                    />
                  </li>
                ))}
              </ol>
              <p className="landing-journey-note">{t("landing.journeyNote")}</p>
            </aside>
          </div>
        </section>
        <section
          id="how"
          className="landing-container landing-section"
          aria-labelledby="how-title"
        >
          <p className="landing-eyebrow">{t("landing.how")}</p>
          <div className="landing-section-heading">
            <h2 id="how-title">{t("landing.howTitle")}</h2>
            <p>{t("landing.howIntro")}</p>
          </div>
          <div className="landing-steps">
            {steps.map(({ key, Icon }, index) => (
              <article key={key}>
                <div className="landing-step-top">
                  <span>0{index + 1}</span>
                  <Icon size={24} aria-hidden="true" />
                </div>
                <h3>{t(`landing.steps.${key}.title`)}</h3>
                <p>{t(`landing.steps.${key}.body`)}</p>
              </article>
            ))}
          </div>
        </section>
        <section
          id="connected"
          className="landing-connected"
          aria-labelledby="connected-title"
        >
          <div className="landing-container landing-connected-grid">
            <div>
              <span className="landing-feature-icon">
                <Bell size={28} aria-hidden="true" />
              </span>
              <p className="landing-eyebrow">{t("landing.connected")}</p>
              <h2 id="connected-title">{t("landing.connectedTitle")}</h2>
              <p>{t("landing.connectedBody")}</p>
            </div>
            <ul>
              {["notifications", "documents", "summary"].map((key) => (
                <li key={key}>
                  <Check size={18} aria-hidden="true" />
                  <div>
                    <h3>{t(`landing.features.${key}.title`)}</h3>
                    <p>{t(`landing.features.${key}.body`)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section
          className="landing-container landing-end"
          aria-labelledby="start-title"
        >
          <div>
            <p className="landing-eyebrow">{t("app.name")}</p>
            <h2 id="start-title">{t("landing.startTitle")}</h2>
            <p>{t("landing.startBody")}</p>
          </div>
          <SButtonLink
            to="/register"
            icon={<ArrowUpRight size={18} aria-hidden="true" />}
          >
            {t("landing.create")}
          </SButtonLink>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="landing-container">
          <span>
            © {new Date().getFullYear()} {t("app.name")}
          </span>
          <nav aria-label={t("landing.legal")}>
            <Link to="/privacy">{t("landing.privacy")}</Link>
            <Link to="/terms">{t("landing.terms")}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
