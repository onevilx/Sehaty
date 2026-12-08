import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { EmptyState } from "../../components/ui/EmptyState";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import * as Popover from "@radix-ui/react-popover";
import {
  CalendarDays,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  RefreshCw,
  X,
} from "lucide-react";
import { useLoad } from "./useLoad";
import type { DayBoard, VisitView, WeekBoard } from "./types";
import { useSocket } from "../../hooks/useSocket";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { LiveIndicator } from "../../components/ui/LiveIndicator";
import { DocumentList } from "./DocumentList";
import { VisitDetails } from "./VisitDetails";
import { BookingReason } from "./BookingReason";
import { useIsMobile } from "../components/ui/use-mobile";
import { useAuth } from "../../auth/AuthContext";
import { SAvatar } from "../../components/ui/SAvatar";
import { useBookingUpdates } from "../../hooks/useBookingUpdates";

function dateOffset(date: string, days: number) {
  const result = new Date(`${date}T12:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function PatientPanel({
  bookingId,
  onAction,
  busy,
}: {
  bookingId: string;
  onAction: (id: string, operation: "call" | "start") => Promise<void>;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useLoad<VisitView>(
    `/doctor/consultations/${encodeURIComponent(bookingId)}`,
  );
  useBookingUpdates(reload, { bookingId });
  if (loading && !data)
    return <InlineState type="loading" title={t("common.loading")} />;
  if (error || !data)
    return (
      <InlineState
        type="error"
        title={t("common.error")}
        message={t("common.requestFailed")}
        action={{ label: t("common.retry"), onClick: () => void reload() }}
      />
    );
  const transition = async (operation: "call" | "start") => {
    if (data.queueEntry) {
      await onAction(data.queueEntry.id, operation);
      await reload();
    }
  };
  return (
    <div className="doctor-patient-panel">
      <header className="doctor-panel-heading">
        <p>{t("doctor.bookingDetails")}</p>
        <h2>
          <IdentityLabel
            name={data.patient?.fullName}
            src={data.patient?.avatarUrl}
            size={28}
          >
            {data.patient?.fullName || t("doctor.patient")}
          </IdentityLabel>
        </h2>
      </header>
      <VisitDetails
        clinic={data.clinic}
        scheduledAt={data.scheduledAt}
        scheduledLocal={data.scheduledLocal}
      />

      <div className="doctor-detail-status">
        <StatusBadge status={data.queueEntry?.status || data.booking.status} />
        <span>
          {t("doctor.visitType")}:{" "}
          {t(`doctor.visitTypes.${data.booking.type}`, {
            defaultValue: data.booking.type,
          })}
        </span>
      </div>
      <BookingReason reason={data.booking.reason} />
      <DocumentList bookingId={bookingId} documents={data.documents} />
      {data.booking.status === "APPROVED" && !data.queueEntry && (
        <p className="doctor-check-in-hint">{t("doctor.checkInRequired")}</p>
      )}
      <div className="workspace-actions doctor-panel-actions">
        {data.queueEntry?.status === "WAITING" && (
          <SButton loading={busy} onClick={() => void transition("call")}>
            {t("doctor.call")}
          </SButton>
        )}
        {data.queueEntry?.status === "CALLED" && (
          <SButton loading={busy} onClick={() => void transition("start")}>
            {t("doctor.start")}
          </SButton>
        )}
        {["IN_PROGRESS", "DONE"].includes(data.booking.status) && (
          <SButtonLink to={`/doctor/consultations/${bookingId}`}>
            {t("doctor.openConsultation")}
          </SButtonLink>
        )}
        {data.patient && (
          <SButtonLink
            variant="secondary"
            to={`/doctor/patients/${data.patient.id}`}
          >
            {t("doctor.patientHistory")}
          </SButtonLink>
        )}
      </div>
    </div>
  );
}

export default function DoctorBoard() {
  const { t, i18n } = useTranslation();
  const PreviousWeekIcon = i18n.dir() === "rtl" ? ArrowRight : ArrowLeft;
  const NextWeekIcon = i18n.dir() === "rtl" ? ArrowLeft : ArrowRight;
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [date, setDate] = useState("");
  const { data, loading, error, reload } = useLoad<WeekBoard>(
    `/doctor/week${date ? `?date=${date}` : ""}`,
  );
  const request = useAuthenticatedRequest();
  const socket = useSocket();
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const resourceId = data?.resource.id;
  useBookingUpdates(reload, { resourceId });
  useEffect(() => {
    if (!resourceId) return;
    const join = () => {
      socket.emit("join-queue", { resourceId });
      void reload();
    };
    const update = (snapshot: { resource?: { id: string } }) => {
      if (snapshot.resource?.id === resourceId) void reload();
    };
    const denied = () => setFailed(true);
    socket.on("connect", join);
    socket.on("queue-updated", update);
    socket.on("exception", denied);
    if (socket.connected) socket.emit("join-queue", { resourceId });
    return () => {
      socket.off("connect", join);
      socket.off("queue-updated", update);
      socket.off("exception", denied);
    };
  }, [socket, resourceId, reload]);
  const action = async (id: string, operation: "call" | "start") => {
    setBusy(true);
    setFailed(false);
    try {
      await request(`/queue/${encodeURIComponent(id)}/${operation}`, {
        method: "POST",
      });
      await reload();
    } catch {
      setFailed(true);
      await reload();
    } finally {
      setBusy(false);
    }
  };
  if (loading && !data)
    return <InlineState type="loading" title={t("common.loading")} />;
  if (error || !data)
    return (
      <InlineState
        type="error"
        title={t("common.error")}
        message={t("doctor.resourceRequired")}
        action={{ label: t("common.retry"), onClick: () => void reload() }}
      />
    );
  const time = (value: string) =>
    new Date(`${value}Z`).toLocaleTimeString(i18n.language, {
      timeZone: "UTC",
      hour: "2-digit",
      minute: "2-digit",
    });
  const formatDate = (value: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${value}T12:00:00Z`).toLocaleDateString(i18n.language, {
      timeZone: "UTC",
      ...options,
    });
  const queue = new Map(
    data.days
      .flatMap((day) => day.queue)
      .map((entry) => [entry.bookingId, entry]),
  );
  const bookings = [
    ...new Map(
      data.days
        .flatMap((day) => day.bookings)
        .map((booking) => [booking.id, booking]),
    ).values(),
  ];
  const counts = ["WAITING", "CALLED", "IN_PROGRESS", "DONE"].map((status) => ({
    status,
    count: bookings.filter(
      (booking) => (queue.get(booking.id)?.status || booking.status) === status,
    ).length,
  }));
  const move = (days: number) => {
    setDate(dateOffset(data.startDate, days));
    setSelected(null);
  };
  const bookingCard = (
    day: DayBoard,
    booking: DayBoard["bookings"][number] | undefined,
    slot: DayBoard["slots"][number] | null,
  ) => {
    const entry = booking && queue.get(booking.id);

    const occurrenceKey = `${day.date}:${slot?.id || "arrival"}:${booking?.id || ""}`;
    const status =
      entry?.status || booking?.status || slot?.status || "AVAILABLE";
    const past =
      status === "AVAILABLE" &&
      slot &&
      new Date(slot.endAt).getTime() < Date.now();
    return (
      <article
        key={slot?.id || booking!.id}
        data-testid={booking ? `booking-${booking.id}` : undefined}
        className={`doctor-slot doctor-slot-${status.toLowerCase()}${past ? " doctor-slot-past" : ""}`}
      >
        {booking ? (
          <Popover.Root
            open={selected === occurrenceKey}
            onOpenChange={(open) =>
              setSelected((current) =>
                open
                  ? occurrenceKey
                  : current === occurrenceKey
                    ? null
                    : current,
              )
            }
          >
            <Popover.Trigger asChild>
              <button type="button" className="doctor-booking">
                <span className="doctor-slot-time">
                  {slot
                    ? `${time(slot.startLocal)}–${time(slot.endLocal)}`
                    : t("doctor.arrival")}
                  <ChevronRight size={14} aria-hidden="true" />
                </span>
                <strong>
                  <IdentityLabel
                    name={booking.patient?.fullName}
                    src={booking.patient?.avatarUrl}
                    size={24}
                  >
                    {booking.patient?.fullName || t("doctor.patient")}
                  </IdentityLabel>
                </strong>
                <span className="doctor-slot-meta">
                  <span>{t(`status.${status}`, { defaultValue: status })}</span>
                  {entry && (
                    <span>
                      {t("doctor.queueRank", { rank: entry.position })}
                    </span>
                  )}
                </span>
              </button>
            </Popover.Trigger>
            {selected === occurrenceKey && (
              <Popover.Portal>
                <Popover.Content
                  className="doctor-theme doctor-booking-popover"
                  side={
                    isMobile
                      ? "bottom"
                      : i18n.dir() === "rtl"
                        ? "left"
                        : "right"
                  }
                  align="start"
                  sticky="always"
                  sideOffset={10}
                  collisionPadding={16}
                  aria-label={t("doctor.bookingDetails")}
                >
                  <Popover.Close
                    className="doctor-dialog-close"
                    aria-label={t("common.close")}
                  >
                    <X size={18} />
                  </Popover.Close>
                  <PatientPanel
                    bookingId={booking.id}
                    onAction={action}
                    busy={busy}
                  />
                  {failed && <p role="alert">{t("common.actionFailed")}</p>}
                </Popover.Content>
              </Popover.Portal>
            )}
          </Popover.Root>
        ) : (
          <div className="doctor-empty-slot">
            <span>
              {slot ? `${time(slot.startLocal)}–${time(slot.endLocal)}` : "—"}
            </span>
            <span>
              {past
                ? t("doctor.pastSlot")
                : t(`status.${status}`, { defaultValue: status })}
            </span>
          </div>
        )}
      </article>
    );
  };
  return (
    <section className="doctor-workspace">
      <div className="doctor-heading">
        <div>
          <p className="doctor-eyebrow">{t("doctor.workspace")}</p>
          <h1>{t("doctor.workspaceTitle")}</h1>
          <p>{t("doctor.weekSubtitle")}</p>
        </div>
        <div className="doctor-assignment">
          <SAvatar
            initials={(user?.full_name || data.resource.name)
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")}
            src={user?.avatar_url}
            alt={user?.full_name}
          />
          <div>
            <strong title={data.resource.name}>
              {user?.full_name || data.resource.name}
            </strong>
            <small>{t("doctor.assignedResource")}</small>
          </div>
        </div>
      </div>
      <div className="doctor-week-toolbar">
        <div className="doctor-week-controls">
          <button
            type="button"
            aria-label={t("doctor.previousWeek")}
            onClick={() => move(-7)}
          >
            <PreviousWeekIcon size={15} />
          </button>
          <button
            type="button"
            aria-label={t("doctor.nextWeek")}
            onClick={() => move(7)}
          >
            <NextWeekIcon size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              setDate("");
              setSelected(null);
              void reload();
            }}
          >
            {t("doctor.today")}
          </button>
        </div>
        <label className="doctor-week-label">
          <strong>
            {formatDate(data.startDate, { day: "numeric", month: "short" })}–
            {formatDate(dateOffset(data.startDate, 6), {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </strong>
          <small>
            {t("doctor.clinicTime")} · {data.timezone}
          </small>
          <input
            type="date"
            aria-label={t("doctor.date")}
            value={date || data.startDate}
            onChange={(event) => {
              setDate(event.target.value);
              setSelected(null);
            }}
          />
        </label>
        <div className="doctor-week-connection">
          <LiveIndicator />
          <button
            type="button"
            onClick={() => void reload()}
            aria-label={t("common.refresh")}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "doctor-spinning" : ""} />
          </button>
        </div>
      </div>
      {failed && <p role="alert">{t("common.actionFailed")}</p>}
      <div className="doctor-queue-summary">
        {counts.map(({ status, count }) => (
          <span
            key={status}
            className={`doctor-count doctor-count-${status.toLowerCase()}`}
          >
            <b>{count}</b> {t(`status.${status}`)}
          </span>
        ))}
        <small>{t("doctor.queueOrder")}</small>
      </div>
      <div
        className="doctor-calendar"
        tabIndex={0}
        role="region"
        aria-label={t("doctor.weekSchedule")}
      >
        <div className="doctor-calendar-grid">
          {data.days.map((day) => {
            const used = new Set<string>();
            const sections = day.schedule.map((schedule) => {
              const slots = day.slots.filter((slot) => {
                const start = slot.startLocal.slice(11, 16);
                return (
                  !used.has(slot.id) &&
                  start >= schedule.startTime &&
                  start < schedule.endTime
                );
              });
              slots.forEach((slot) => used.add(slot.id));
              return {
                id: schedule.id,
                title: `${schedule.startTime}–${schedule.endTime}`,
                slots,
              };
            });
            const other = day.slots.filter((slot) => !used.has(slot.id));
            if (other.length)
              sections.push({
                id: "other",
                title: t("doctor.otherSlots"),
                slots: other,
              });
            const slotIds = new Set(day.slots.map((slot) => slot.id));
            const arrivals = day.bookings.filter(
              (booking) => !booking.slotId || !slotIds.has(booking.slotId),
            );
            return (
              <section
                className="doctor-calendar-day"
                key={day.date}
                aria-label={formatDate(day.date, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              >
                <header>
                  <div>
                    <strong>{formatDate(day.date, { weekday: "long" })}</strong>
                    <span>
                      {formatDate(day.date, { day: "numeric", month: "short" })}
                    </span>
                  </div>
                  <small>
                    {t("doctor.slotCount", { count: day.slots.length })} ·{" "}
                    {t("doctor.sessionCount", { count: day.schedule.length })}
                  </small>
                </header>
                <div className="doctor-day-scroll">
                  {sections.map((group) => (
                    <div className="doctor-availability" key={group.id}>
                      <h2>{group.title}</h2>
                      <p>{t("doctor.availability")}</p>
                      {group.slots.map((slot) =>
                        bookingCard(
                          day,
                          day.bookings.find(
                            (booking) =>
                              booking.slotId === slot.id &&
                              !["CANCELLED", "REJECTED", "EXPIRED"].includes(
                                booking.status,
                              ),
                          ),
                          slot,
                        ),
                      )}
                      {!loading && !group.slots.length && (
                        <EmptyState density="compact" title={t("doctor.noGeneratedSlots")} />
                      )}
                    </div>
                  ))}
                  {arrivals.length > 0 && (
                    <div className="doctor-availability">
                      <h2>{t("doctor.arrivals")}</h2>
                      {arrivals.map((booking) =>
                        bookingCard(day, booking, null),
                      )}
                    </div>
                  )}
                  {!loading && !sections.length && !arrivals.length && (
                    <EmptyState
                      density="compact"
                      icon={<CalendarDays />}
                      title={t("doctor.noSchedule")}
                    />
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <div className="doctor-calendar-footer">
        <small>{t("doctor.scrollHint")}</small>
        <span>{t("doctor.weekSchedule")}</span>
      </div>
      <div className="doctor-legend">
        {[
          "AVAILABLE",
          "BOOKED",
          "WAITING",
          "CALLED",
          "IN_PROGRESS",
          "DONE",
        ].map((status) => (
          <span
            key={status}
            className={`doctor-legend-${status.toLowerCase()}`}
          >
            {t(`status.${status}`)}
          </span>
        ))}
      </div>
    </section>
  );
}

