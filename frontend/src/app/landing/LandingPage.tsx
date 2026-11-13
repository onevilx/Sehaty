import { useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { LanguageSwitcher } from "../../components/ui/LanguageSwitcher";
import { SButtonLink } from "../../components/ui/SButton";
import menuIcon from "../../assets/landing/menu.svg";
import { Artwork, Brand } from "./Artwork";
import { VisitStory } from "./VisitStory";
import { useVisitStory } from "./useVisitStory";
import type { StoryVariant } from "./story";
import "../../styles/landing.css";

export default function LandingPage() {
  const { t, i18n } = useTranslation();
  const { track, progress, reduced, width } = useVisitStory();
  const arabic = i18n.dir() === "rtl";
  const mobile = width < 768;
  const variant =
    `${mobile ? "mobile" : "desktop"}-${arabic ? "ar" : "en"}` as StoryVariant;
  const [menuOpen, setMenuOpen] = useState(false);
  const signatureWidth = mobile ? width - 48 : Math.min(width, 1440) - 128;
  const roleWidth = mobile ? 112 : 394.667;
  const header = (
    <header className="landing-header">
      <Link to="/" aria-label={t("app.name")}>
        <Brand arabic={arabic} compact={mobile} />
      </Link>
      <div className="landing-nav-actions">
        <nav
          className="landing-desktop-nav"
          aria-label={t("landing.navigation")}
        >
          <a href="#journey">{t("landing.journey")}</a>
          <a href="#roles">{t("landing.who")}</a>
        </nav>
        <LanguageSwitcher compact />
        <Link to="/login" className="landing-nav-signin">
          {t("landing.login")}
        </Link>
        <DropdownMenu.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="landing-menu-trigger"
              aria-label={t("landing.menu")}
            >
              <img src={menuIcon} alt="" width={24} height={24} />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content
            className="landing-mobile-menu"
            align={arabic ? "start" : "end"}
            sideOffset={8}
          >
            <DropdownMenu.Item asChild>
              <a href="#journey">{t("landing.journey")}</a>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <a href="#roles">{t("landing.who")}</a>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link to="/login">{t("landing.login")}</Link>
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </div>
    </header>
  );
  return (
    <div className="landing-theme">
      <a className="landing-skip" href="#main">
        {t("landing.skip")}
      </a>
      <main id="main" tabIndex={-1}>
        {reduced ? (
          <div className="landing-reduced-story">
            {[0, 0.19, 0.26, 0.43, 0.5, 0.59, 0.7, 0.79].map((at, index) => (
              <section key={at} id={index === 1 ? "journey" : undefined}>
                <VisitStory
                  variant={variant}
                  width={width}
                  progress={at}
                  header={index === 0 ? header : undefined}
                />
              </section>
            ))}
          </div>
        ) : (
          <div className="landing-story-track" ref={track}>
            <span id="journey" className="landing-journey-anchor" />
            <div className="landing-pinned-scene">
              <VisitStory
                variant={variant}
                width={width}
                progress={progress}
                header={header}
              />
            </div>
          </div>
        )}
        <section
          id="roles"
          className="landing-roles"
          aria-labelledby="roles-title"
        >
          <div className="landing-roles-intro">
            <h2 id="roles-title">
              {(
                t("landing.rolesTitle", { returnObjects: true }) as string[]
              ).map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </h2>
            <p>{t("landing.rolesIntro")}</p>
          </div>
          <div className="landing-role-grid">
            <Artwork
              name="roles-connection"
              box={[
                0,
                0,
                mobile ? 342 : 1248,
                mobile ? (224 * 342) / 1248 : 224,
              ]}
              className="landing-role-connection"
            />
            {(["patient", "reception", "doctor"] as const).map((role) => (
              <article
                key={role}
                className={`landing-role landing-role-${role}`}
                id={`role-${role}`}
              >
                <div className="landing-role-art">
                  <Artwork
                    name={mobile ? "roles-arc-mobile" : "roles-arc"}
                    box={[0, 0, roleWidth, mobile ? 176 : 224]}
                  />
                  {role === "patient" ? (
                    <Artwork
                      name="patient-relief"
                      box={mobile ? [-14, -5, 140, 224] : [97.33, -4, 200, 320]}
                    />
                  ) : role === "reception" ? (
                    <>
                      <Artwork
                        name="receptionist"
                        box={
                          mobile
                            ? [-61.5, -5, 235, 169.2]
                            : [22.33, -2, 350, 252]
                        }
                      />
                      <div className="landing-role-request" aria-hidden="true">
                        {!mobile && <span dir="ltr">SH-0930</span>}
                        <span dir="ltr">09:30</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <Artwork
                        name="doctor"
                        box={
                          mobile ? [-19, -4, 150, 180] : [77.33, -4, 240, 288]
                        }
                      />
                      <div className="landing-role-desk" aria-hidden="true">
                        <span />
                      </div>
                    </>
                  )}
                </div>
                <div className="landing-role-copy">
                  <p className="landing-eyebrow">
                    {t(`landing.roles.${role}.label`)}
                  </p>
                  <h3>{t(`landing.roles.${role}.title`)}</h3>
                  <p>{t(`landing.roles.${role}.body`)}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section
          className="landing-invitation"
          aria-labelledby="invitation-title"
        >
          <div className="landing-invitation-contours" aria-hidden="true">
            <Artwork
              name="cta-contours"
              box={[0, 0, width, (width * 394) / 1440]}
            />
          </div>
          <h2 id="invitation-title">
            {(
              t("landing.invitationTitle", { returnObjects: true }) as string[]
            ).map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </h2>
          <p>{t("landing.invitationBody")}</p>
          <SButtonLink to="/login">{t("landing.login")}</SButtonLink>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <Link
            to="/"
            className="landing-footer-brand"
            aria-label={t("app.name")}
          >
            <Brand arabic={arabic} />
          </Link>
          <div className="landing-footer-about">
            <h2>{t("landing.footerTitle")}</h2>
            <p>{t("landing.footerBody")}</p>
            <p className="landing-footer-signoff">
              {t("landing.footerSignoff")}
            </p>
          </div>
          <div className="landing-footer-links">
            <nav aria-label={t("landing.forVisit")}>
              <h3>{t("landing.forVisit")}</h3>
              <a href="#role-patient">{t("landing.patients")}</a>
              <a href="#role-doctor">{t("landing.doctors")}</a>
              <a href="#role-reception">{t("landing.reception")}</a>
            </nav>
            <nav aria-label={t("landing.explore")}>
              <h3>{t("landing.explore")}</h3>
              <a href="#roles">{t("landing.who")}</a>
              <a href="#journey">{t("landing.journey")}</a>
              <button
                type="button"
                disabled
                title={t("common.featureUnavailable")}
              >
                {t("landing.contact")}
              </button>
            </nav>
          </div>
          <div className="landing-footer-bottom">
            <p>{t("landing.copyright", { year: new Date().getFullYear() })}</p>
            <nav aria-label={t("landing.legal")}>
              <Link to="/privacy">{t("landing.privacy")}</Link>
              <Link to="/terms">{t("landing.terms")}</Link>
            </nav>
            <LanguageSwitcher />
          </div>
          <div
            className="landing-signature"
            aria-hidden="true"
            style={{
              width: signatureWidth,
              height: (signatureWidth * (arabic ? 544 : 392)) / 1312,
            }}
          >
            {arabic ? (
              <div
                className="landing-signature-ar"
                style={{ transform: `scale(${signatureWidth / 1312})` }}
              >
                <p>صحتي</p>
              </div>
            ) : (
              <Artwork
                name="signature-en"
                box={[0, 0, signatureWidth, (signatureWidth * 392) / 1312]}
              />
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
