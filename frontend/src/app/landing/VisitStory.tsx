import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { SButtonLink } from "../../components/ui/SButton";
import reviewIcon from "../../assets/landing/review.svg";
import queueIcon from "../../assets/landing/queue.svg";
import check from "../../assets/landing/check.svg";
import clock from "../../assets/landing/clock.svg";
import documentIcon from "../../assets/landing/document.svg";
import { Artwork } from "./Artwork";
import {
  storyAt,
  poseFor,
  type Box,
  type Moment,
  type StoryVariant,
} from "./story";

const boxStyle = ([left, top, width, height]: Box): CSSProperties => ({
  left,
  top,
  width,
  height,
});
const roomFor = (state: string) =>
  state.startsWith("PlayD") || state === "F" || state === "GCalled"
    ? "reception"
    : state === "G"
      ? "consultation"
      : state === "H"
        ? "exit"
        : "patient";
const standing = (state: string) =>
  state === "F" || state === "GCalled"
    ? "arrival"
    : state === "G"
      ? "listening"
      : state === "H"
        ? "completed"
        : null;

function visibility(a: boolean, b: boolean, mix: number) {
  if (a === b) return a ? 1 : 0;

  return a ? Math.max(0, 1 - mix * 2) : Math.max(0, mix * 2 - 1);
}

function DemoVisitCard({
  state,
  arabicMobile = false,
}: {
  state: Moment[1];
  arabicMobile?: boolean;
}) {
  const { t } = useTranslation();
  const reception = state.startsWith("PlayD");
  const after = ["F", "GCalled", "G", "H"].includes(state);
  const approved = state === "PlayDApproved" || state === "PlayE";
  const submitted = state === "PlayCSent";
  const status = approved
    ? "approved"
    : state === "F"
      ? "checkedIn"
      : state === "GCalled"
        ? "called"
        : state === "G"
          ? "inConsultation"
          : state === "H"
            ? "completed"
            : submitted
              ? "awaiting"
              : reception
                ? "reviewing"
                : state === "PlayBTime"
                  ? "availableTime"
                  : "timeSelected";
  if (arabicMobile && ["PlayDChat", "PlayDPress"].includes(state))
    return (
      <div className="landing-visit-card landing-ar-review" aria-hidden="true">
        <div className="landing-visit-identity">
          <span dir="ltr">SH-0930</span>
          <span>{t("landing.demo.patient")}</span>
        </div>
        <div className="landing-ar-review-time">
          <strong>{t("landing.demo.consultation")}</strong>
          <b dir="ltr">09:30</b>
        </div>
        <div className="landing-visit-status">
          <img src={reviewIcon} width={16} height={16} alt="" />
          {t("landing.demo.reviewing")}
        </div>
        <p className="landing-visit-document">
          <img src={documentIcon} width={16} height={16} alt="" />
          {t("landing.demo.identity")}
        </p>
        <div className="landing-ar-review-chat">
          <small>{t("landing.demo.chatTitle")}</small>
          <p>{t("landing.demo.chatReception")}</p>
          <p>{t("landing.demo.chatPatient")}</p>
          <p>{t("landing.demo.chatThanks")}</p>
        </div>
        <span
          className={`landing-demo-send${state === "PlayDPress" ? " is-pressed" : ""}`}
        >
          {t("landing.demo.approve")}
        </span>
      </div>
    );
  if (arabicMobile && state === "GCalled")
    return (
      <div
        className="landing-visit-card landing-called-card"
        aria-hidden="true"
      >
        <div className="landing-visit-identity">
          <span dir="ltr">SH-0930</span>
          <span>{t("landing.demo.patient")}</span>
        </div>
        <p className="landing-called-label">{t("landing.demo.queueUpdate")}</p>
        <strong className="landing-called-title">
          {t("landing.demo.yourTurn")}
        </strong>
        <p>
          {t("landing.demo.consultation")} · <span dir="ltr">09:30</span>
        </p>
        <p>{t("landing.demo.doctorWaiting")}</p>
        <small className="landing-visit-status">
          {t("landing.demo.called")}
        </small>
      </div>
    );
  return (
    <div
      className={`landing-visit-card${reception ? " landing-review-card" : ""}`}
      aria-hidden="true"
    >
      <div className="landing-visit-identity">
        <span dir="ltr">SH-0930</span>
        <span>{t("landing.demo.patient")}</span>
      </div>
      <strong>{t("landing.demo.consultation")}</strong>
      <div className="landing-visit-time">
        <strong dir="ltr">09:30</strong>
        {!reception && <span>{t("landing.demo.date")}</span>}
      </div>
      <div
        className={`landing-visit-status${approved || after ? " landing-visit-positive" : ""}`}
      >
        <img
          src={approved || after ? check : clock}
          width={16}
          height={16}
          alt=""
        />
        <span>{t(`landing.demo.${status}`)}</span>
      </div>
      {!after && state !== "PlayBTime" && (
        <>
          <p className="landing-visit-document">
            <img src={documentIcon} alt="" width={16} height={16} />
            {t("landing.demo.identity")}
          </p>
          {!reception && (
            <p className="landing-visit-document">
              <img src={documentIcon} alt="" width={16} height={16} />
              {t("landing.demo.report")}
            </p>
          )}
          {state === "PlayDChat" && (
            <div className="landing-demo-chat">
              <small>{t("landing.demo.chatTitle")}</small>
              <p>{t("landing.demo.chatReception")}</p>
              <p>{t("landing.demo.chatPatient")}</p>
              <p>{t("landing.demo.chatThanks")}</p>
            </div>
          )}
        </>
      )}
      {state === "PlayBTime" && (
        <div className="landing-demo-times">
          <span>09:00</span>
          <strong>09:30</strong>
          <span>10:00</span>
        </div>
      )}
      {[
        "PlayBReady",
        "PlayCReady",
        "PlayCPress",
        "PlayDReceive",
        "PlayDChat",
        "PlayDPress",
        "PlayBSelected",
      ].includes(state) && (
        <span
          className={`landing-demo-send${["PlayCPress", "PlayDPress"].includes(state) ? " is-pressed" : ""}`}
        >
          {t(
            `landing.demo.${reception ? "approve" : state === "PlayBSelected" ? "attach" : "send"}`,
          )}
        </span>
      )}
      {state === "G" && (
        <div className="landing-visit-documents">
          <p>{t("landing.demo.identity")}</p>
          <p>{t("landing.demo.report")}</p>
        </div>
      )}
      <p className="landing-visit-hint">
        {arabicMobile && state === "F" && (
          <img src={queueIcon} width={18} height={18} alt="" />
        )}
        {t(
          `landing.demo.${state === "H" ? "thanks" : state === "F" ? "waitingHint" : state === "GCalled" ? "calledHint" : state === "G" ? "documents" : approved ? (reception ? "notified" : "approvedHint") : submitted ? "submitted" : reception ? "reviewHint" : "notSent"}`,
        )}
      </p>
    </div>
  );
}

export function VisitStory({
  progress,
  variant,
  width,
  height,
  header,
  hero = false,
  staticScene = false,
}: {
  progress: number;
  variant: StoryVariant;
  width: number;
  height: number;
  header?: React.ReactNode;
  hero?: boolean;
  staticScene?: boolean;
}) {
  const { t } = useTranslation();
  const heroRef = useRef<HTMLDivElement>(null);
  const [heroHeight, setHeroHeight] = useState(0);
  useEffect(() => {
    const element = heroRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setHeroHeight(element.getBoundingClientRect().height),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const mobile = variant.startsWith("mobile");
  const arabic = variant.endsWith("ar");
  const { moment, next, boxes, mix } = storyAt(progress, variant);
  const state = moment[1],
    nextState = next[1];
  const designWidth = mobile ? 390 : 1440;
  const designHeight = mobile ? 844 : 1000;
  const scale = Math.min(width / designWidth, height / designHeight);
  const extraHeight = Math.max(0, height / scale - designHeight);
  const opacity = (test: (s: string) => boolean) =>
    visibility(test(state), test(nextState), mix);
  const crossfade = (test: (s: string) => boolean) =>
    Number(test(state)) * (1 - mix) + Number(test(nextState)) * mix;
  const namedBox = (name: string, fallback: Box): Box =>
    boxes[name] || fallback;
  const firstPose = poseFor(state),
    secondPose = poseFor(nextState);
  const seatedOpacity = opacity((s) => !standing(s));
  const patientStage = namedBox("patient-stage", [
    0,
    0,
    designWidth,
    designHeight,
  ]);
  const patient = [
    ...namedBox(
      "patient",
      mobile ? [154, 480, 206, 329.6] : [850, 480, 328, 524.8],
    ),
  ] as Box;

  const actingWidth = (s: string, fallback: number) =>
    mobile
      ? s.startsWith("PlayD") && arabic
        ? 112
        : s === "PlayA"
          ? 252
          : fallback
      : s.startsWith("PlayD")
        ? 240
        : s === "PlayA"
          ? 328
          : 560;
  const fromWidth = actingWidth(state, patient[2]);
  const toWidth = actingWidth(nextState, patient[2]);
  patient[2] = fromWidth + (toWidth - fromWidth) * mix;
  patient[3] = patient[2] * 1.6;
  const heroOpacity = hero ? 1 : Math.max(0, 1 - progress / 0.055);
  const currentCopy = moment[2];
  const copyBox = namedBox(
    "copy/narrative",
    mobile ? [24, 108, 342, 170] : [96, 154, 660, 220],
  );
  const showCard = state !== "PlayA";
  const card =
    arabic && mobile && state === "GCalled"
      ? ([24, 500, 342, 214] as Box)
      : namedBox(
          state === "G" ? "workstation/monitor" : "request/ui",
          mobile ? [24, 500, 342, 240] : [594, 510, 344, 260],
        );
  const heroTop = Math.max(
    mobile ? 96 : 136,
    (namedBox("copy/hero", [0, 126, 0, 0])[1] + extraHeight * 0.3) * scale,
  );
  const heroClearance = mobile
    ? Math.max(
        0,
        (heroTop + heroHeight + 24) / scale - patient[1] - extraHeight,
      ) * heroOpacity
    : 0;
  const artworkOffset = extraHeight + heroClearance;
  const viewportBoxStyle = ([
    x,
    y,
    boxWidth,
    boxHeight,
  ]: Box): CSSProperties => ({
    left: (width - designWidth * scale) / 2 + x * scale,
    top: y * scale,
    width: boxWidth * scale,
    height: boxHeight * scale,
  });
  const stageStyle: CSSProperties = {
    width: designWidth,
    height: height / scale,
    left: (width - designWidth * scale) / 2,
    transform: `scale(${scale})`,
  };
  return (
    <div
      className="landing-story-viewport"
      style={{ height: height + (staticScene ? heroClearance * scale : 0) }}
      data-scene={state}
    >
      <div className="landing-story-canvas" style={stageStyle}>
        <div
          className="landing-story-illustrations"
          style={{ transform: `translateY(${artworkOffset}px)` }}
        >
          {(["patient", "reception", "consultation", "exit"] as const).map(
            (room) => (
              <Artwork
                key={room}
                name={`room-${room}`}
                box={namedBox(
                  `environment/${room === "exit" ? "clinic-exit" : `${room}-room`}`,
                  [0, 0, 1440, 1000],
                )}
                flip={arabic && !mobile && room === "patient"}
                opacity={crossfade(
                  (s) =>
                    !(arabic && mobile && ["F", "GCalled"].includes(s)) &&
                    roomFor(s) === room,
                )}
              />
            ),
          )}
          <Artwork
            name="plants"
            box={namedBox("foreground/plants", [-62, 630, 283.8, 412.8])}
            flip={arabic && !mobile}
            opacity={crossfade((s) => roomFor(s) === "patient")}
            style={{ zIndex: 30 }}
          />
          <div
            className="landing-patient-home-window"
            aria-hidden="true"
            style={{
              ...boxStyle(patientStage),
              opacity: opacity((s) => s.startsWith("PlayD")),
              pointerEvents: "none",
            }}
          >
            {arabic && mobile ? (
              <>
                <Artwork
                  name="patient-window-base"
                  box={[-105, -1, 288, 200]}
                />
                <Artwork
                  name="patient-window-detail"
                  box={[-105, -1, 288, 200]}
                />
              </>
            ) : (
              <>
                <Artwork name="room-patient" box={[-236, -25, 604.8, 420]} />
                <Artwork name="plants" box={[-37, 319, 118.8, 172.8]} />
                <div>
                  <strong>{t("landing.demo.withPatient")}</strong>
                  <p>{t("landing.demo.atHome")}</p>
                </div>
              </>
            )}
          </div>
          <div
            className="landing-seated-patient"
            aria-hidden="true"
            style={{ ...boxStyle(patientStage), opacity: seatedOpacity }}
          >
            <Artwork
              name={firstPose}
              box={patient}
              opacity={firstPose === secondPose ? 1 : 1 - mix}
            />
            {firstPose !== secondPose && (
              <Artwork name={secondPose} box={patient} opacity={mix} />
            )}
          </div>
          {arabic && mobile && state.startsWith("PlayD") ? (
            <div
              className="landing-reception-crop"
              aria-hidden="true"
              style={{
                left: 196,
                top: 285,
                width: 194,
                height: 195,
                opacity: opacity((s) => s.startsWith("PlayD")),
              }}
            >
              <Artwork
                name="reception-review-base"
                box={[272, 0, 430, 309.6]}
                flip
              />
              <Artwork
                name="reception-review-detail"
                box={[272, 0, 430, 309.6]}
                flip
              />
            </div>
          ) : (
            <>
              <Artwork
                name={mobile ? "receptionist-mobile" : "receptionist"}
                box={
                  mobile && ["F", "GCalled"].includes(state)
                    ? [arabic ? 240 : 150, 275, 360, 259.2]
                    : namedBox(
                        "character/reception-workstation",
                        mobile ? [30, 270, 420, 302.4] : [20, 270, 1000, 720],
                      )
                }
                flip={arabic}
                opacity={opacity(
                  (s) => s.startsWith("PlayD") || s === "F" || s === "GCalled",
                )}
                style={{ zIndex: 20 }}
              />
            </>
          )}
          {(["arrival", "listening", "completed"] as const).map((pose) => (
            <Artwork
              key={pose}
              name={`patient-${pose}`}
              box={namedBox(
                `character/patient-${pose}`,
                mobile ? [20, 282, 150, 270] : [170, 285, 330, 594],
              )}
              flip={arabic}
              opacity={opacity((s) => standing(s) === pose)}
              style={{ zIndex: 20 }}
            />
          ))}
          <Artwork
            name="doctor"
            box={namedBox("character/doctor", [700, 300, 500, 600])}
            flip={arabic}
            opacity={opacity((s) => s === "G")}
            style={{ zIndex: 20 }}
          />
          <div
            className="landing-consultation-desk"
            aria-hidden="true"
            style={{
              ...boxStyle(
                namedBox("workstation/consultation-desk", [650, 710, 730, 200]),
              ),
              opacity: opacity((s) => s === "G"),
            }}
          >
            <span />
            <i />
            <b />
          </div>
        </div>
        <div
          className="landing-story-overlays"
          style={{ transform: `translateY(${artworkOffset}px)` }}
        >
          {arabic && mobile && ["PlayDChat", "PlayDPress"].includes(state) && (
            <>
              <div className="landing-reception-display" aria-hidden="true" />
              <div className="landing-patient-reply" aria-hidden="true">
                {t("landing.demo.replyShort")}
              </div>
              <Artwork name="phone-reply" box={[126, 403.2, 29.6, 29.8]} />
            </>
          )}
          {showCard && (
            <div
              className={`landing-card-plane${state === "G" ? " landing-card-monitor" : ""}`}
              style={boxStyle(card)}
            >
              <DemoVisitCard state={state} arabicMobile={arabic && mobile} />
            </div>
          )}
        </div>
      </div>
      <div
        className="landing-hero-copy"
        ref={heroRef}
        style={{
          ...viewportBoxStyle(
            namedBox(
              "copy/hero",
              mobile ? [24, 108, 342, 336] : [140, 126, 1160, 504],
            ),
          ),
          top: heroTop,
          opacity: heroOpacity,
          pointerEvents: heroOpacity > 0.5 ? "auto" : "none",
        }}
        aria-hidden={heroOpacity < 0.5}
      >
        <p className="landing-eyebrow">{t("landing.eyebrow")}</p>
        <h1>
          {(t("landing.heroLines", { returnObjects: true }) as string[]).map(
            (line, index) => (
              <span key={index}>{line}</span>
            ),
          )}
        </h1>
        <p className="landing-hero-description">{t("landing.subtitle")}</p>
        <div className="landing-hero-actions">
          <SButtonLink
            to="/login"
            tabIndex={heroOpacity < 0.5 ? -1 : undefined}
          >
            {t("landing.heroCta")}
          </SButtonLink>
          <a href="#journey" tabIndex={heroOpacity < 0.5 ? -1 : undefined}>
            {t("landing.discover")}
          </a>
        </div>
      </div>
      {currentCopy !== "hero" && (
        <div
          className="landing-scene-copy"
          style={{
            ...viewportBoxStyle(copyBox),
            transform: `translateY(${extraHeight * scale * 0.25}px)`,
          }}
        >
          <p className="landing-eyebrow">
            {t(`landing.story.${currentCopy}.label`)}
          </p>
          <h2>{t(`landing.story.${currentCopy}.title`)}</h2>
          <p>{t(`landing.story.${currentCopy}.body`)}</p>
        </div>
      )}
      {header}
    </div>
  );
}

