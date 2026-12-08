import { usePatientTranslation } from "../../i18n/patient";
import { useEffect, useRef, useState } from "react";
import { SButton } from "../../components/ui/SButton";
import { RefreshButton } from "../../components/ui/RefreshButton";
import { addDays, todayInZone, weekStart } from "./booking-time";
import type { Slot } from "./booking-types";
import previousIcon from "../../assets/booking/previous.svg";
import nextIcon from "../../assets/booking/next.svg";
import type { BookingWorkspaceState } from "./useBookingWorkspace";

interface BookingCalendarProps {
  workspace: BookingWorkspaceState;
  locale: string;
  narrow: boolean;
  onSelectSlot: (slot: Slot) => void;
}

export default function BookingCalendar({
  workspace,
  locale,
  narrow,
  onSelectSlot,
}: BookingCalendarProps) {
  const { text } = usePatientTranslation();

  const [mobileDay, setMobileDay] = useState("");
  const dayStrip = useRef<HTMLDivElement>(null);
  const time = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: workspace.clinic?.timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(value));
  const dateLabel = (value: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, {
      ...options,
      timeZone: "UTC",
    }).format(new Date(`${value}T12:00:00Z`));
  const submitted = workspace.booking && workspace.booking.status !== "DRAFT";
  const ownHold = workspace.active && Boolean(workspace.token);
  const pendingAssociation = Boolean(
    workspace.token && !workspace.hold && !submitted,
  );
  const dates = workspace.week
    ? Array.from({ length: 7 }, (_, index) => addDays(workspace.week, index))
    : [];
  const unavailable = Boolean(
    workspace.busy ||
    workspace.active ||
    pendingAssociation ||
    submitted ||
    workspace.resource?.status !== "ONLINE",
  );
  useEffect(() => {
    const today = workspace.clinic
      ? todayInZone(workspace.clinic.timezone)
      : "";
    setMobileDay(
      today >= workspace.week &&
        today <= addDays(workspace.week || "2000-01-01", 6)
        ? today
        : workspace.week,
    );
  }, [workspace.week, workspace.clinic]);
  useEffect(() => {
    if (!narrow) return;
    const button = Array.from(
      dayStrip.current?.querySelectorAll("button") ?? [],
    ).find((item) => item.dataset.date === mobileDay);
    button?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [mobileDay, narrow]);
  if (!workspace.resource || !workspace.clinic) return null;
  return (
    <section
      className="booking-calendar"
      aria-label={text("Weekly availability")}
    >
      <div className="booking-week-heading">
        <h2>
          {dateLabel(workspace.week, { day: "numeric", month: "short" })} –{" "}
          {dateLabel(addDays(workspace.week, 6), {
            day: "numeric",
            month: "short",
            ...(narrow ? {} : { year: "numeric" }),
          })}
        </h2>
        <div className="booking-week-actions">
          <button
            aria-label={text("Previous week")}
            onClick={() => workspace.setWeek(addDays(workspace.week, -7))}
          >
            <img src={previousIcon} alt="" />
          </button>
          <button
            onClick={() =>
              workspace.setWeek(
                weekStart(todayInZone(workspace.clinic!.timezone)),
              )
            }
          >
            {text("Today")}
          </button>
          <button
            aria-label={text("Next week")}
            onClick={() => workspace.setWeek(addDays(workspace.week, 7))}
          >
            <img src={nextIcon} alt="" />
          </button>
        </div>
      </div>
      <p className="patient-secondary booking-small">
        {text("Clinic time ·")} {workspace.clinic?.timezone}
      </p>
      <div
        className="booking-day-pickers"
        role="group"
        aria-label={text("Choose a day")}
        ref={dayStrip}
      >
        {dates.map((date) => (
          <button
            key={date}
            data-date={date}
            aria-pressed={mobileDay === date}
            onClick={() => setMobileDay(date)}
          >
            <span>{dateLabel(date, { weekday: "short" })}</span>
            <strong>{dateLabel(date, { day: "numeric" })}</strong>
          </button>
        ))}
      </div>
      {mobileDay && (
        <div className="booking-mobile-date">
          <h3>
            {dateLabel(mobileDay, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </h3>
          <p className="booking-small patient-secondary">
            {text("Time options: {{count}}", {
              count: workspace.days[mobileDay]?.slots.length ?? 0,
            })}
          </p>
        </div>
      )}
      <div className="booking-week-grid">
        {dates.map((date) => {
          const day = workspace.days[date];
          return (
            <div
              className={`booking-day ${mobileDay === date ? "booking-day-visible" : ""}`}
              key={date}
              aria-label={date}
            >
              {!day || day.loading ? (
                <p className="booking-small">{text("Loading…")}</p>
              ) : day.error ? (
                <div>
                  <p className="booking-small">{text("Times unavailable.")}</p>
                  <button
                    className="booking-text-button"
                    onClick={workspace.refreshCalendar}
                  >
                    {text("Retry")}
                  </button>
                </div>
              ) : day.slots.length === 0 ? (
                <p className="booking-no-times">
                  {text("No times.")}
                  <br />
                  {text("Try another day.")}
                </p>
              ) : (
                day.slots.map((slot) => {
                  const past = Date.parse(slot.startAt) <= Date.now();
                  const heldHere =
                    ownHold && workspace.hold?.slotId === slot.id;
                  const label = heldHere
                    ? text("Held for you")
                    : past
                      ? text("Past")
                      : {
                          AVAILABLE: text("Available"),
                          HELD: text("On hold"),
                          BOOKED: text("Booked"),
                          BLOCKED: text("Blocked"),
                        }[slot.status];
                  return (
                    <button
                      key={slot.id}
                      className={`booking-slot booking-slot-${slot.status.toLowerCase()} ${heldHere ? "booking-slot-own" : ""}`}
                      aria-pressed={workspace.selected?.id === slot.id}
                      aria-label={`${date} ${time(slot.startAt)} ${label}`}
                      disabled={
                        unavailable || past || slot.status !== "AVAILABLE"
                      }
                      onClick={() => {
                        onSelectSlot(slot);
                      }}
                    >
                      <strong>{time(slot.startAt)}</strong>
                      <span>{label}</span>
                    </button>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
      <div className="booking-legend">
        <span>{text("Available")}</span>
        <span>{text("On hold")}</span>
        <span>{text("Booked")}</span>
        <span>{text("Blocked")}</span>
      </div>
      <RefreshButton
        className="patient-desktop-refresh"
        aria-label={text("Refresh availability")}
        title={text("Refresh availability")}
        onClick={workspace.refreshCalendar}
      />
      <p className="booking-small patient-secondary">
        {text(
          "Your five-minute countdown begins only after the hold is confirmed.",
        )}
      </p>
    </section>
  );
}

