import {
  IdentityAvatar,
  IdentityLabel,
} from "../../components/ui/IdentityAvatar";
import { EmptyState } from "../../components/ui/EmptyState";
import { AdminSelect, type AdminSelectOption } from "../admin/shared/AdminControls";
import { SButton } from "../../components/ui/SButton";
import { RefreshButton } from "../../components/ui/RefreshButton";
import {
  receptionText,
  receptionLocale,
  receptionStatus,
  receptionError,
  useReceptionTranslation,
} from "./reception-i18n";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Users,
  ArrowDown,
  ArrowUp,
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { useNavigate } from "react-router";

import { PatientInspector } from "./PatientInspector";
import { VisitInspector } from "./VisitInspector";
import { useReceptionVisits } from "./useReceptionVisits";
import type {
  ReceptionPatient,
  ReceptionVisit,
  VisitBookingStatus,
} from "./visits-types";

type WorkspaceTab = "appointments" | "patients";
type AppointmentScope = "today" | "upcoming" | "all" | "history";
type VisitKind = "all" | "consultation" | "machine";
type PatientSort = "recent" | "name";

const PAGE_SIZE = 7;
const STATUS_OPTIONS: Array<{
  label: string;
  value: VisitBookingStatus | "all";
}> = [
  { label: "All statuses", value: "all" },
  { label: "Submitted", value: "SUBMITTED" },
  { label: "In review", value: "IN_REVIEW" },
  { label: "Approved", value: "APPROVED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Cancelled", value: "CANCELLED" },
  { label: "In queue", value: "IN_QUEUE" },
  { label: "In progress", value: "IN_PROGRESS" },
  { label: "Done", value: "DONE" },
];

function startOfWeek(value: Date) {
  const date = new Date(value);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(value: Date, amount: number) {
  const date = new Date(value);
  date.setDate(date.getDate() + amount);
  return date;
}

function dateKey(value: Date | string, timeZone: string) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).format(date);
}

function calendarKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function formatCalendarDate(value: Date) {
  return new Intl.DateTimeFormat(receptionLocale(), {
    day: "2-digit",
    month: "short",
  }).format(value);
}

function formatTime(value: string | null, timeZone: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(receptionLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date(value));
}

function formatShortDate(value: string | null, timeZone: string) {
  if (!value) return receptionText("Unscheduled");
  return new Intl.DateTimeFormat(receptionLocale(), {
    day: "2-digit",
    month: "short",
    timeZone,
  }).format(new Date(value));
}

function humanize(value: string) {
  return receptionStatus(value);
}

function referenceForVisit(visit: ReceptionVisit) {
  return `SH-${visit.id.replaceAll("-", "").slice(0, 4).toUpperCase()}`;
}

function actionForStatus(status: VisitBookingStatus) {
  if (status === "APPROVED") return receptionText("Check in");
  if (status === "SUBMITTED" || status === "IN_REVIEW")
    return receptionText("Open review");
  if (status === "IN_QUEUE") return receptionText("View queue");
  return receptionText("View details");
}

function appointmentArrival(status: VisitBookingStatus) {
  if (status === "IN_QUEUE") return receptionText("Waiting");
  if (status === "IN_PROGRESS") return receptionText("In progress");
  if (status === "DONE") return receptionText("Completed");
  return receptionText("Not checked in");
}

interface FilterMenuProps<T extends string> {
  label: string;
  value: T;
  options: AdminSelectOption<T>[];
  onChange: (value: T) => void;
}

function FilterMenu<T extends string>({
  label,
  value,
  options,
  onChange,
}: FilterMenuProps<T>) {
  return (
    <AdminSelect
      label={label}
      value={value}
      onChange={(nextValue) => onChange(nextValue as T)}
      options={options.map((option) => ({
        ...option,
        label: option.identity ? option.label : receptionText(option.label),
      }))}
      className="reception-select"
    />
  );
}

export default function ReceptionVisitsPage() {
  const { timeZone, locale } = useReceptionTranslation();
  const navigate = useNavigate();
  const {
    visits,
    isLoading,
    errorMessage,
    checkingInId,
    actionError,
    canCheckIn,
    refresh,
    loadDetails,
    checkIn,
  } = useReceptionVisits();
  const today = new Date(`${dateKey(new Date(), timeZone)}T12:00:00`);
  const [tab, setTab] = useState<WorkspaceTab>("appointments");
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today));
  const [selectedDate, setSelectedDate] = useState(() => calendarKey(today));
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<AppointmentScope>("today");
  const [kind, setKind] = useState<VisitKind>("all");
  const [resource, setResource] = useState("all");
  const [status, setStatus] = useState<VisitBookingStatus | "all">("all");
  const [visitSort, setVisitSort] = useState<{
    field: "time" | "patient";
    direction: "asc" | "desc";
  }>({ field: "time", direction: "asc" });
  const [patientSort, setPatientSort] = useState<PatientSort>("recent");
  const [patientPage, setPatientPage] = useState(1);
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const clinicToday = new Date(`${dateKey(new Date(), timeZone)}T12:00:00`);
    setSelectedDate(calendarKey(clinicToday));
    setWeekStart(startOfWeek(clinicToday));
  }, [timeZone]);

  const resourceOptions = useMemo(() => {
    const options = new Map<string, AdminSelectOption>();
    for (const visit of visits) {
      if (!visit.resourceName || options.has(visit.resourceId)) continue;
      options.set(visit.resourceId, {
        label: visit.resourceName,
        value: visit.resourceId,
        identity: {
          avatarUrl: visit.resourceAvatarUrl,
          type: visit.resourceType,
        },
      });
    }
    return [...options.values()];
  }, [visits]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStart],
  );

  const patients = useMemo<ReceptionPatient[]>(() => {
    const grouped = new Map<string, ReceptionVisit[]>();
    visits.forEach((visit) => {
      const current = grouped.get(visit.patientId) ?? [];
      current.push(visit);
      grouped.set(visit.patientId, current);
    });

    return [...grouped.entries()].map(([patientId, appointments]) => {
      const ordered = [...appointments].sort(
        (left, right) =>
          new Date(right.createdAt).getTime() -
          new Date(left.createdAt).getTime(),
      );
      const upcoming =
        appointments
          .filter(
            (visit) =>
              visit.slotStartAt && new Date(visit.slotStartAt) >= today,
          )
          .sort(
            (left, right) =>
              new Date(left.slotStartAt!).getTime() -
              new Date(right.slotStartAt!).getTime(),
          )[0] ?? null;

      return {
        id: patientId,
        name: ordered[0]?.patientName ?? receptionText("Patient"),
        avatarUrl: ordered[0]?.patientAvatarUrl,
        reference: `PT-${patientId.replaceAll("-", "").slice(0, 8).toUpperCase()}`,
        contact: null,
        appointments: ordered,
        nextVisit: upcoming,
        latestActivity: ordered[0].status,
      };
    });
  }, [visits, locale]);

  const visibleVisits = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const todayKey = calendarKey(today);
    return visits
      .filter((visit) => {
        const visitDate = visit.slotStartAt
          ? dateKey(visit.slotStartAt, timeZone)
          : null;
        if (scope === "today" && visitDate !== selectedDate) return false;
        if (
          scope === "upcoming" &&
          (!visit.slotStartAt || visitDate! < todayKey)
        )
          return false;
        if (
          scope === "history" &&
          (!visit.slotStartAt || visitDate! >= todayKey)
        )
          return false;
        if (
          kind === "consultation" &&
          visit.type.toLowerCase() !== "consultation"
        )
          return false;
        if (kind === "machine" && visit.type.toLowerCase() === "consultation")
          return false;
        if (resource !== "all" && visit.resourceId !== resource) return false;
        if (status !== "all" && visit.status !== status) return false;
        if (!normalizedSearch) return true;
        return [visit.patientName, referenceForVisit(visit), visit.resourceName]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(normalizedSearch));
      })
      .sort((left, right) => {
        const leftTime = left.slotStartAt
          ? new Date(left.slotStartAt).getTime()
          : Infinity;
        const rightTime = right.slotStartAt
          ? new Date(right.slotStartAt).getTime()
          : Infinity;
        if (
          visitSort.field === "time" &&
          !left.slotStartAt &&
          right.slotStartAt
        )
          return 1;
        if (
          visitSort.field === "time" &&
          left.slotStartAt &&
          !right.slotStartAt
        )
          return -1;
        const order =
          visitSort.field === "patient"
            ? (left.patientName ?? "").localeCompare(
                right.patientName ?? "",
                locale,
              )
            : leftTime - rightTime;
        return order * (visitSort.direction === "asc" ? 1 : -1);
      });
  }, [
    kind,
    resource,
    scope,
    search,
    selectedDate,
    status,
    visits,
    visitSort,
    locale,
    timeZone,
  ]);

  function sortVisits(field: "time" | "patient") {
    setVisitSort((current) => ({
      field,
      direction:
        current.field === field && current.direction === "asc" ? "desc" : "asc",
    }));
  }
  function sortIcon(field: "time" | "patient") {
    const Icon =
      visitSort.field !== field
        ? ArrowDownUp
        : visitSort.direction === "asc"
          ? ArrowUp
          : ArrowDown;
    return <Icon size={12} aria-hidden="true" />;
  }
  const visiblePatients = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return patients
      .filter(
        (patient) =>
          !normalizedSearch ||
          [patient.name, patient.reference, patient.contact]
            .filter(Boolean)
            .some((value) => value!.toLowerCase().includes(normalizedSearch)),
      )
      .sort((left, right) =>
        patientSort === "name"
          ? left.name.localeCompare(right.name)
          : new Date(right.appointments[0].createdAt).getTime() -
            new Date(left.appointments[0].createdAt).getTime(),
      );
  }, [patientSort, patients, search]);

  const patientPageCount = Math.max(
    1,
    Math.ceil(visiblePatients.length / PAGE_SIZE),
  );
  const pagedPatients = visiblePatients.slice(
    (patientPage - 1) * PAGE_SIZE,
    patientPage * PAGE_SIZE,
  );
  const selectedVisit =
    visits.find((visit) => visit.id === selectedVisitId) ?? null;
  const selectedPatient =
    patients.find((patient) => patient.id === selectedPatientId) ?? null;

  function clearFilters() {
    setSearch("");
    setScope("today");
    setKind("all");
    setResource("all");
    setStatus("all");
    setPatientSort("recent");
    setSelectedDate(calendarKey(today));
    setWeekStart(startOfWeek(today));
    setPatientPage(1);
  }

  function handleVisitAction(visit: ReceptionVisit) {
    if (visit.status === "APPROVED") {
      if (canCheckIn) {
        void checkIn(visit.id).catch(() => {});
      }
      return;
    }
    if (visit.status === "SUBMITTED" || visit.status === "IN_REVIEW") {
      navigate(`/reception/reviews/${visit.id}`);
      return;
    }
    if (visit.status === "IN_QUEUE") {
      navigate("/reception/queue");
      return;
    }
    setSelectedVisitId(visit.id);
  }

  return (
    <section className="visits-page">
      <header className="visits-heading">
        <div>
          <span>{receptionText("RECEPTION OPERATIONS")}</span>
          <h1>{receptionText("Visits & Patients")}</h1>
          <p>
            {receptionText("Find appointments and access patient information.")}
          </p>
        </div>
        <div className="reception-heading-actions">
          <small>{receptionText("Clinic local time")}</small>
          <RefreshButton loading={isLoading} onClick={() => void refresh()} />
        </div>
      </header>

      <div
        className="visits-tabs"
        role="tablist"
        aria-label={receptionText("Visits and patients")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "appointments"}
          className={tab === "appointments" ? "active" : ""}
          onClick={() => {
            setTab("appointments");
            setSearch("");
          }}
        >
          {receptionText("Appointments")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "patients"}
          className={tab === "patients" ? "active" : ""}
          onClick={() => {
            setTab("patients");
            setSearch("");
          }}
        >
          {receptionText("Patients")}
        </button>
      </div>

      {tab === "appointments" ? (
        <>
          <section
            className="visits-date-panel"
            aria-label={receptionText("Appointment dates")}
          >
            <div className="visits-week-toolbar">
              <SButton
                variant="secondary"
                type="button"
                className="visits-today"
                onClick={() => {
                  setWeekStart(startOfWeek(today));
                  setSelectedDate(calendarKey(today));
                  setScope("today");
                }}
              >
                {receptionText("Today")}
              </SButton>
              <button
                type="button"
                className="visits-icon-button"
                aria-label={receptionText("Previous week")}
                onClick={() => setWeekStart((current) => addDays(current, -7))}
              >
                <ChevronLeft size={17} />
              </button>
              <span>
                {formatCalendarDate(weekDays[0])}–
                {formatCalendarDate(weekDays[6])} {weekDays[6].getFullYear()}
              </span>
              <button
                type="button"
                className="visits-icon-button"
                aria-label={receptionText("Next week")}
                onClick={() => setWeekStart((current) => addDays(current, 7))}
              >
                <ChevronRight size={17} />
              </button>
              <label className="visits-date-picker">
                {receptionText("Pick a date")}
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (!value) return;
                    setSelectedDate(value);
                    setWeekStart(startOfWeek(new Date(`${value}T12:00:00`)));
                    setScope("today");
                  }}
                />
              </label>
            </div>
            <div className="visits-week-days">
              {weekDays.map((day) => {
                const key = calendarKey(day);
                return (
                  <button
                    key={key}
                    type="button"
                    className={selectedDate === key ? "active" : ""}
                    onClick={() => {
                      setSelectedDate(key);
                      setScope("today");
                    }}
                  >
                    <span>
                      {new Intl.DateTimeFormat(receptionLocale(), {
                        weekday: "short",
                      }).format(day)}
                    </span>
                    <strong>{day.getDate()}</strong>
                  </button>
                );
              })}
            </div>
            <div className="visits-appointment-filters">
              <label className="visits-search">
                <Search size={16} aria-hidden="true" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={receptionText(
                    "Patient name or booking reference",
                  )}
                />
              </label>
              <FilterMenu<AppointmentScope>
                label={receptionText("Appointment scope")}
                value={scope}
                onChange={setScope}
                options={[
                  { label: "Today", value: "today" },
                  { label: "Upcoming", value: "upcoming" },
                  { label: "All appointments", value: "all" },
                  { label: "History", value: "history" },
                ]}
              />
              <FilterMenu<VisitKind>
                label={receptionText("Visit type")}
                value={kind}
                onChange={setKind}
                options={[
                  { label: "All types", value: "all" },
                  { label: "Consultations", value: "consultation" },
                  { label: "Machine bookings", value: "machine" },
                ]}
              />
              <FilterMenu
                label={receptionText("Resource")}
                value={resource}
                onChange={setResource}
                options={[
                  { label: "All resources", value: "all" },
                  ...resourceOptions,
                ]}
              />
              <FilterMenu<VisitBookingStatus | "all">
                label={receptionText("Booking status")}
                value={status}
                onChange={setStatus}
                options={STATUS_OPTIONS}
              />
              <SButton
                variant="secondary"
                type="button"
                className="visits-clear"
                onClick={clearFilters}
              >
                {receptionText("Clear filters")}
              </SButton>
            </div>
          </section>

          <section className="visits-register">
            <header>
              <h2>{receptionText("Appointment register")}</h2>
              <span>
                {receptionText("Booking and arrival tracked separately")}
              </span>
            </header>
            <div className="visits-table visits-appointments-table">
              <div className="visits-table-head">
                <span>
                  <button
                    type="button"
                    onClick={() => sortVisits("time")}
                    aria-label={receptionText("Sort appointments by time")}
                  >
                    {receptionText("Time")}
                    {sortIcon("time")}
                  </button>
                </span>
                <span>
                  <button
                    type="button"
                    onClick={() => sortVisits("patient")}
                    aria-label={receptionText("Sort appointments by patient")}
                  >
                    {receptionText("Patient")}
                    {sortIcon("patient")}
                  </button>
                </span>
                <span>{receptionText("Resource")}</span>
                <span>{receptionText("Visit type")}</span>
                <span>{receptionText("Booking status")}</span>
                <span>{receptionText("Arrival / Queue")}</span>
                <span>{receptionText("Action")}</span>
              </div>
              <div className="visits-table-body">
                {isLoading ? (
                  <div className="visits-table-state">
                    {receptionText("Loading appointments…")}
                  </div>
                ) : errorMessage ? (
                  <div className="visits-table-state error" role="alert">
                    <strong>
                      {receptionText("Appointments could not be loaded")}
                    </strong>
                    <span>{receptionError(errorMessage)}</span>
                    <button type="button" onClick={() => void refresh()}>
                      {receptionText("Try again")}
                    </button>
                  </div>
                ) : visibleVisits.length === 0 ? (
                  <EmptyState
                    density="compact"
                    icon={<CalendarDays />}
                    title={receptionText("No appointments found")}
                    message={receptionText("Try another date or clear the filters.")}
                  />
                ) : (
                  visibleVisits.map((visit) => (
                    <div
                      className="visits-table-row"
                      key={visit.id}
                      onClick={() => setSelectedVisitId(visit.id)}
                    >
                      <span className="visits-time">
                        <strong>
                          {formatTime(visit.slotStartAt, timeZone)}
                        </strong>
                        <small>
                          {formatShortDate(visit.slotStartAt, timeZone)}
                        </small>
                      </span>
                      <span className="visits-patient">
                        <strong>
                          <IdentityLabel
                            name={visit.patientName}
                            src={visit.patientAvatarUrl}
                            size={28}
                          >
                            {visit.patientName ?? receptionText("Patient")}
                          </IdentityLabel>
                        </strong>
                        <small>{referenceForVisit(visit)}</small>
                      </span>
                      <span>
                        <IdentityLabel
                          name={visit.resourceName}
                          src={visit.resourceAvatarUrl}
                          type={visit.resourceType}
                          size={24}
                        >
                          {visit.resourceName ?? receptionText("Unassigned")}
                        </IdentityLabel>
                      </span>
                      <span>{humanize(visit.type)}</span>
                      <span>
                        <em
                          className={`visits-status ${visit.status.toLowerCase().replaceAll("_", "-")}`}
                        >
                          {humanize(visit.status)}
                        </em>
                      </span>
                      <span className="visits-muted">
                        {appointmentArrival(visit.status)}
                      </span>
                      <span>
                        <SButton
                          variant="secondary"
                          style={
                            visit.status === "APPROVED"
                              ? {
                                  background: "var(--doctor-soft)",
                                  borderColor: "transparent",
                                }
                              : undefined
                          }
                          type="button"
                          className={
                            visit.status === "APPROVED" ? "primary" : ""
                          }
                          disabled={checkingInId === visit.id}
                          onClick={(event) => {
                            event.stopPropagation();
                            handleVisitAction(visit);
                          }}
                        >
                          {checkingInId === visit.id
                            ? receptionText("Checking in…")
                            : actionForStatus(visit.status)}
                        </SButton>
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
            <footer>{receptionText("Authorized clinic records")}</footer>
          </section>
        </>
      ) : (
        <>
          <section className="visits-patient-toolbar">
            <label className="visits-search">
              <Search size={16} aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPatientPage(1);
                }}
                placeholder={receptionText(
                  "Name, contact or patient reference",
                )}
              />
            </label>
            <FilterMenu
              label={receptionText("Sort patients")}
              value={patientSort}
              onChange={(value) => {
                setPatientSort(value);
                setPatientPage(1);
              }}
              options={[
                { label: "Recent activity", value: "recent" },
                { label: "Patient name", value: "name" },
              ]}
            />
            <SButton
              variant="secondary"
              type="button"
              className="visits-clear"
              onClick={clearFilters}
            >
              {receptionText("Clear")}
            </SButton>
          </section>

          <section className="visits-register">
            <header>
              <h2>{receptionText("Patient directory")}</h2>
              <span>{receptionText("One record per patient")}</span>
            </header>
            <div className="visits-table visits-patients-table">
              <div className="visits-table-head">
                <span>{receptionText("Patient")}</span>
                <span>{receptionText("Contact")}</span>
                <span>{receptionText("Appointments")}</span>
                <span>{receptionText("Next visit")}</span>
                <span>{receptionText("Latest activity")}</span>
                <span>{receptionText("Action")}</span>
              </div>
              <div className="visits-table-body">
                {isLoading ? (
                  <div className="visits-table-state">
                    {receptionText("Loading patient directory…")}
                  </div>
                ) : errorMessage ? (
                  <div className="visits-table-state error" role="alert">
                    <strong>
                      {receptionText("Patients could not be loaded")}
                    </strong>
                    <span>{receptionError(errorMessage)}</span>
                    <button type="button" onClick={() => void refresh()}>
                      {receptionText("Try again")}
                    </button>
                  </div>
                ) : pagedPatients.length === 0 ? (
                  <EmptyState
                    density="compact"
                    icon={<Users />}
                    title={receptionText("No patients found")}
                    message={search.trim()
                      ? receptionText("Try another name or clear the search.")
                      : undefined}
                    action={search.trim() ? {
                      label: receptionText("Clear search & filters"),
                      onClick: clearFilters,
                    } : undefined}
                  />
                ) : (
                  pagedPatients.map((patient) => (
                    <div
                      className="visits-table-row"
                      key={patient.id}
                      onClick={() => setSelectedPatientId(patient.id)}
                    >
                      <span className="visits-patient-with-avatar">
                        <IdentityAvatar
                          name={patient.name}
                          src={patient.avatarUrl}
                        />
                        <span>
                          <strong>{patient.name}</strong>
                          <small>{patient.reference}</small>
                        </span>
                      </span>
                      <span>{patient.contact ?? "—"}</span>
                      <span>
                        <strong>{patient.appointments.length}</strong>
                      </span>
                      <span>
                        {patient.nextVisit
                          ? `${formatTime(patient.nextVisit.slotStartAt, timeZone)} · ${formatShortDate(patient.nextVisit.slotStartAt, timeZone)}`
                          : "—"}
                      </span>
                      <span>{humanize(patient.latestActivity)}</span>
                      <span>
                        <SButton
                          variant="secondary"
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedPatientId(patient.id);
                          }}
                        >
                          {receptionText("View patient")}
                        </SButton>
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
            <footer className="visits-pagination">
              <span>{receptionText("Authorized clinic records")}</span>
              <SButton
                variant="secondary"
                style={{ width: 44, padding: 0 }}
                type="button"
                aria-label={receptionText("Previous patient page")}
                disabled={patientPage === 1}
                onClick={() => setPatientPage((page) => page - 1)}
              >
                <ChevronLeft size={16} />
              </SButton>
              <strong>
                {receptionText("Page {{page}} of {{total}}", {
                  page: patientPage,
                  total: patientPageCount,
                })}
              </strong>
              <SButton
                variant="secondary"
                style={{ width: 44, padding: 0 }}
                type="button"
                aria-label={receptionText("Next patient page")}
                disabled={patientPage === patientPageCount}
                onClick={() => setPatientPage((page) => page + 1)}
              >
                <ChevronRight size={16} />
              </SButton>
            </footer>
          </section>
        </>
      )}

      {actionError && (
        <div className="visits-action-error" role="alert">
          {receptionError(actionError)}
        </div>
      )}

      {selectedVisit && (
        <VisitInspector
          visit={selectedVisit}
          loadDetails={loadDetails}
          onClose={() => setSelectedVisitId(null)}
          onOpenPatient={(patientId) => {
            setSelectedVisitId(null);
            setTab("patients");
            setSelectedPatientId(patientId);
          }}
        />
      )}
      {selectedPatient && (
        <PatientInspector
          patient={selectedPatient}
          onClose={() => setSelectedPatientId(null)}
          onOpenVisit={(bookingId) => {
            setSelectedPatientId(null);
            setSelectedVisitId(bookingId);
          }}
        />
      )}
    </section>
  );
}

