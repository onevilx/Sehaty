import { useEffect, useState } from "react";
import {
  isRouteErrorResponse,
  useLocation,
  useNavigate,
  useRouteError,
} from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/AuthContext";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import { Artwork } from "../landing/Artwork";
import { PublicHeader, useViewportWidth } from "../landing/PublicChrome";
import "../../styles/public-pages.css";

export type ErrorStatus = 401 | 403 | 404 | 500;

/** Figma SYSTEM / Error pages, 4312:239; approved art is shared with landing. */
export default function SystemErrorPage({
  status,
  onRetry,
}: {
  status: ErrorStatus;
  onRetry?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const width = useViewportWidth();
  const arabic = i18n.dir() === "rtl";
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    document.title = `${status} — ${t(`systemErrors.${status}.title`)} | Sehaty`;
  }, [status, t, i18n.resolvedLanguage]);
  const switchAccount = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (isAuthenticated) await logout();
      navigate("/login", {
        replace: true,
        state: {
          from:
            location.state?.from ??
            (status === 401 && location.pathname !== "/401"
              ? location
              : undefined),
        },
      });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const goBack = () => {
    // A directly opened unknown URL has no safe in-app history entry.
    if (Number(window.history.state?.idx) > 0) navigate(-1);
    else navigate("/", { replace: true });
  };
  const retry = () => (onRetry ? onRetry() : window.location.reload());
  return (
    <div className="landing-theme system-error-page" data-error-status={status}>
      <a className="landing-skip" href="#error-main">
        {t("landing.skip")}
      </a>
      <div
        className={`system-error-scene${arabic ? " is-rtl" : ""}`}
        aria-hidden="true"
      >
        <Artwork name="room-patient" box={[0, 0, 1440, 1000]} opacity={0.55} />
        <Artwork
          name="plants"
          box={[arabic ? 1100 : 170, 680, 170, 247.2727]}
          opacity={0.75}
        />
      </div>
      <PublicHeader mobile={width < 768} simple />
      <main id="error-main" className="system-error-main" tabIndex={-1}>
        <section
          className="system-error-card"
          aria-labelledby="error-title"
          aria-describedby="error-message"
        >
          <p className="system-error-code" dir="ltr">
            {status}
          </p>
          <div className="system-error-copy">
            <h1 id="error-title">{t(`systemErrors.${status}.title`)}</h1>
            <p id="error-message">{t(`systemErrors.${status}.message`)}</p>
          </div>
          <div className="system-error-actions">
            {status === 401 ? (
              <SButton loading={busy} onClick={() => void switchAccount()}>
                {t(busy ? "systemErrors.openingSignIn" : "systemErrors.signIn")}
              </SButton>
            ) : status === 500 ? (
              <SButton onClick={retry}>{t("systemErrors.retry")}</SButton>
            ) : (
              <SButtonLink to="/">{t("systemErrors.home")}</SButtonLink>
            )}
            {status === 403 ? (
              <SButton
                variant="secondary"
                loading={busy}
                onClick={() => void switchAccount()}
              >
                {t(
                  busy
                    ? "systemErrors.signingOut"
                    : "systemErrors.switchAccount",
                )}
              </SButton>
            ) : status === 404 ? (
              <SButton variant="secondary" onClick={goBack}>
                {t("systemErrors.back")}
              </SButton>
            ) : (
              <SButtonLink variant="secondary" to="/">
                {t("systemErrors.home")}
              </SButtonLink>
            )}
          </div>
          {failed && (
            <p role="alert">
              {t(
                status === 401
                  ? "systemErrors.signInFailed"
                  : "systemErrors.switchFailed",
              )}
            </p>
          )}
        </section>
      </main>
      <footer className="system-error-footer">
        {t("landing.footerTitle")}
      </footer>
    </div>
  );
}

/** Deliberately show no exception messages, stack traces, or server payloads. */
export function RouteErrorPage() {
  const error = useRouteError();
  const status: ErrorStatus =
    isRouteErrorResponse(error) &&
    (error.status === 401 || error.status === 403 || error.status === 404)
      ? error.status
      : 500;
  return <SystemErrorPage status={status} />;
}
