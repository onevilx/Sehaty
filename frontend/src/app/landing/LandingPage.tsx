import { PublicHeader, PublicFooter } from "./PublicChrome";
import { useTranslation } from "react-i18next";
import { SButtonLink } from "../../components/ui/SButton";
import { Artwork } from "./Artwork";
import { VisitStory } from "./VisitStory";
import { useVisitStory } from "./useVisitStory";
import type { StoryVariant } from "./story";
import "../../styles/landing.css";

export default function LandingPage() {
  const { t, i18n } = useTranslation();
  const { track, progress, reduced, width, height } = useVisitStory();
  const arabic = i18n.dir() === "rtl";
  const mobile = width < 768;
  const variant =
    `${mobile ? "mobile" : "desktop"}-${arabic ? "ar" : "en"}` as StoryVariant;
  const staticStory =
    reduced || height < 640 || (mobile && height < (width * 844) / 390);
  const roleWidth = mobile ? 112 : 394.667;
  const roleScale = mobile
    ? 1
    : Math.min(
        1,
        (Math.min(width, 1440) -
          (width <= 1250 ? 80 : 192) -
          (width <= 1250 ? 48 : 64)) /
          3 /
          roleWidth,
      );
  const header = <PublicHeader mobile={mobile} landing />;
  return (
    <div className="landing-theme">
      <a className="landing-skip" href="#main">
        {t("landing.skip")}
      </a>
      <main id="main" tabIndex={-1}>
        {staticStory ? (
          <div className="landing-reduced-story">
            {[0, 0.19, 0.26, 0.43, 0.5, 0.59, 0.7, 0.79].map((at, index) => (
              <section key={at} id={index === 1 ? "journey" : undefined}>
                <VisitStory
                  variant={variant}
                  staticScene
                  width={width}
                  height={Math.max(
                    Math.max(height, 640),
                    (width * (mobile ? 844 : 1000)) / (mobile ? 390 : 1440),
                  )}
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
                height={height}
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
                <div
                  className="landing-role-art"
                  style={{ height: mobile ? 176 : 224 * roleScale }}
                >
                  <div
                    className="landing-role-art-canvas"
                    style={{
                      width: roleWidth,
                      height: mobile ? 176 : 224,
                      transform: `scale(${roleScale})`,
                    }}
                  >
                    <Artwork
                      name={mobile ? "roles-arc-mobile" : "roles-arc"}
                      box={[0, 0, roleWidth, mobile ? 176 : 224]}
                    />
                    {role === "patient" ? (
                      <Artwork
                        name="patient-relief"
                        box={
                          mobile ? [-14, -5, 140, 224] : [97.33, -4, 200, 320]
                        }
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
                        <div
                          className="landing-role-request"
                          aria-hidden="true"
                        >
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
      <PublicFooter width={width} landing />
    </div>
  );
}

