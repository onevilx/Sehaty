import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import {
  PublicFooter,
  PublicHeader,
  useViewportWidth,
} from "../landing/PublicChrome";
import "../../styles/public-pages.css";

/** Copy and responsive layout: Figma 3603:78461–3603:79533. */
export default function LegalPage({
  document,
}: {
  document: "privacy" | "terms";
}) {
  const { t, i18n } = useTranslation();
  const width = useViewportWidth();
  const sections = t(`legalPages.${document}.sections`, {
    returnObjects: true,
  }) as { title: string; body: string }[];
  const related = document === "privacy" ? "terms" : "privacy";
  useEffect(() => {
    window.scrollTo(0, 0);
    globalThis.document.title = `${t(`legalPages.${document}.title`)} | Sehaty`;
  }, [document, i18n.resolvedLanguage, t]);
  return (
    <div className="landing-theme public-document">
      <a className="landing-skip" href="#legal-main">
        {t("landing.skip")}
      </a>
      <PublicHeader mobile={width < 768} />
      <main id="legal-main" className="legal-main" tabIndex={-1}>
        <article className="legal-article" aria-labelledby="legal-title">
          <SButtonLink className="legal-back" variant="secondary" to="/">
            {t("legalPages.back")}
          </SButtonLink>
          <header className="legal-intro">
            <p className="legal-eyebrow">
              {t(`legalPages.${document}.eyebrow`)}
            </p>
            <h1 id="legal-title">{t(`legalPages.${document}.title`)}</h1>
            <p className="legal-description">
              {t(`legalPages.${document}.intro`)}
            </p>
            <p className="legal-notice">{t("legalPages.notice")}</p>
          </header>
          <hr />
          {sections.map((section, index) => (
            <section key={index} aria-labelledby={`legal-section-${index}`}>
              <h2 id={`legal-section-${index}`}>{section.title}</h2>
              <p>{section.body}</p>
            </section>
          ))}
          <aside className="legal-related" aria-label={t("legalPages.related")}>
            <h2>{t("legalPages.related")}</h2>
            <div>
              <SButton
                variant="secondary"
                disabled
                title={t("common.featureUnavailable")}
              >
                {t("landing.contact")}
              </SButton>
              <SButtonLink variant="secondary" to={`/${related}`}>
                {t(`legalPages.${related}.title`)}
              </SButtonLink>
            </div>
          </aside>
        </article>
      </main>
      <PublicFooter width={width} />
    </div>
  );
}
