import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { LanguageSwitcher } from "../../components/ui/LanguageSwitcher";
import menuIcon from "../../assets/landing/menu.svg";
import { Artwork, Brand } from "./Artwork";
import "../../styles/landing.css";

export function useViewportWidth() {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return width;
}

export function PublicHeader({
  mobile,
  landing = false,
  simple = false,
}: {
  mobile: boolean;
  landing?: boolean;
  simple?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const arabic = i18n.dir() === "rtl";
  const [menuOpen, setMenuOpen] = useState(false);
  const prefix = landing ? "" : "/";
  return (
    <header
      className={`landing-header${simple ? " public-header-simple" : ""}`}
    >
      <Link to="/" aria-label={t("app.name")}>
        <Brand arabic={arabic} compact={mobile} />
      </Link>
      <div className="landing-nav-actions">
        {!simple && (
          <nav
            className="landing-desktop-nav"
            aria-label={t("landing.navigation")}
          >
            <a href={`${prefix}#journey`}>{t("landing.journey")}</a>
            <a href={`${prefix}#roles`}>{t("landing.who")}</a>
          </nav>
        )}
        <LanguageSwitcher compact />
        {!simple && (
          <Link to="/login" className="landing-nav-signin">
            {t("landing.login")}
          </Link>
        )}
        {!simple && (
          <DropdownMenu.Root
            dir={i18n.dir()}
            open={menuOpen}
            onOpenChange={setMenuOpen}
          >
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
              align="end"
              sideOffset={8}
            >
              <DropdownMenu.Item asChild>
                <a href={`${prefix}#journey`}>{t("landing.journey")}</a>
              </DropdownMenu.Item>
              <DropdownMenu.Item asChild>
                <a href={`${prefix}#roles`}>{t("landing.who")}</a>
              </DropdownMenu.Item>
              <DropdownMenu.Item asChild>
                <Link to="/login">{t("landing.login")}</Link>
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Root>
        )}
      </div>
    </header>
  );
}

export function PublicFooter({
  width,
  landing = false,
}: {
  width: number;
  landing?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const arabic = i18n.dir() === "rtl";
  const mobile = width < 768;
  const prefix = landing ? "" : "/";
  const signatureWidth = mobile ? width - 48 : Math.min(width, 1440) - 128;
  return (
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
          <p className="landing-footer-signoff">{t("landing.footerSignoff")}</p>
        </div>
        <div className="landing-footer-links">
          <nav aria-label={t("landing.forVisit")}>
            <h3>{t("landing.forVisit")}</h3>
            <a href={`${prefix}#role-patient`}>{t("landing.patients")}</a>
            <a href={`${prefix}#role-doctor`}>{t("landing.doctors")}</a>
            <a href={`${prefix}#role-reception`}>{t("landing.reception")}</a>
          </nav>
          <nav aria-label={t("landing.explore")}>
            <h3>{t("landing.explore")}</h3>
            <a href={`${prefix}#roles`}>{t("landing.who")}</a>
            <a href={`${prefix}#journey`}>{t("landing.journey")}</a>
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
  );
}
