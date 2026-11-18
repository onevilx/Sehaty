import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";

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
const STATUS_OPTIONS: Array<{ labelKey: string; value: VisitBookingStatus | "all" }> = [
  { labelKey: "visits.status.all", value: "all" },
  { labelKey: "visits.status.SUBMITTED", value: "SUBMITTED" },
  { labelKey: "visits.status.IN_REVIEW", value: "IN_REVIEW" },
  { labelKey: "visits.status.APPROVED", value: "APPROVED" },
  { labelKey: "visits.status.REJECTED", value: "REJECTED" },
  { labelKey: "visits.status.CANCELLED", value: "CANCELLED" },
  { labelKey: "visits.status.IN_QUEUE", value: "IN_QUEUE" },
  { labelKey: "visits.status.IN_PROGRESS", value: "IN_PROGRESS" },
  { labelKey: "visits.status.DONE", value: "DONE" },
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

function dateKey(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Africa/Casablanca",
  }).format(date);
}

function formatTime(value: string | null, locale: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

function formatShortDate(value: string | null, locale: string, fallback: string) {
  if (!value) return fallback;
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

function referenceForVisit(visit: ReceptionVisit) {
  return `SH-${visit.id.replaceAll("-", "").slice(0, 4).toUpperCase()}`;
}

function actionKeyForStatus(status: VisitBookingStatus) {
  if (status === "APPROVED") return "visits.actions.checkIn";
  if (status === "SUBMITTED" || status === "IN_REVIEW") return "visits.actions.openReview";
  if (status === "IN_QUEUE") return "visits.actions.viewQueue";
  return "visits.actions.viewDetails";
}

function arrivalKeyForStatus(status: VisitBookingStatus) {
  if (status === "IN_QUEUE") return "visits.arrival.waiting";
  if (status === "IN_PROGRESS") return "visits.arrival.inProgress";
  if (status === "DONE") return "visits.arrival.completed";
  return "visits.arrival.notCheckedIn";
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

interface FilterMenuProps<T extends string> {
  label: string;
  value: T;
  options: Array<{ label: string; value: T }>;
  onChange: (value: T) => void;
}

function FilterMenu<T extends string>({
  label,
  value,
  options,
  onChange,
}: FilterMenuProps<T>) {
  return (
    <label className="visits-filter-menu">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </label>
  );
}

export default function ReceptionVisitsPage() {
  const { t, i18n } = useTranslation("reception");
  const navigate = useNavigate();
  const locale = i18n.resolvedLanguage === "ar" ? "ar-MA" : "en-GB";
  const unscheduled = t("visits.fallback.unscheduled");
  const {
    visits,
    isLoading,
    errorMessage,
    checkingInId,
    actionError,
    refresh,
    loadDetails,
    checkIn,
  } = useReceptionVisits();
  const today = new Date();
  const [tab, setTab] = useState<WorkspaceTab>("appointments");
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today));
  const [selectedDate, setSelectedDate] = useState(() => dateKey(today));
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<AppointmentScope>("today");
  const [kind, setKind] = useState<VisitKind>("all");
  const [resource, setResource] = useState("all");
  const [status, setStatus] = useState<VisitBookingStatus | "all">("all");
  const [patientSort, setPatientSort] = useState<PatientSort>("recent");
  const [patientPage, setPatientPage] = useState(1);
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);

  const resources = useMemo(
    () => [...new Set(visits.map((visit) => visit.resourceName).filter(Boolean))] as string[],
    [visits],
  );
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

    return [...grouped.entries()].map(([patientId, appointments], index) => {
      const ordered = [...appointments].sort(
        (left, right) =>
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
      );
      const upcoming = appointments
        .filter((visit) => visit.slotStartAt && new Date(visit.slotStartAt) >= today)
        .sort(
          (left, right) =>
            new Date(left.slotStartAt!).getTime() - new Date(right.slotStartAt!).getTime(),
        )[0] ?? null;

      return {
        id: patientId,
        name: ordered[0]?.patientName ?? t("visits.fallback.patient"),
        reference: `PT-${String(index + 1).padStart(4, "0")}`,
        contact: null,
        appointments: ordered,
        nextVisit: upcoming,
        latestActivity: ordered[0].status,
      };
    });
  }, [t, visits]);

  const visibleVisits = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const todayKey = dateKey(today);
    return visits
      .filter((visit) => {
        const visitDate = visit.slotStartAt ? dateKey(visit.slotStartAt) : null;
        if (scope === "today" && visitDate !== selectedDate) return false;
        if (scope === "upcoming" && (!visit.slotStartAt || visitDate! < todayKey)) return false;
        if (scope === "history" && (!visit.slotStartAt || visitDate! >= todayKey)) return false;
        if (kind === "consultation" && visit.type.toLowerCase() !== "consultation") return false;
        if (kind === "machine" && visit.type.toLowerCase() === "consultation") return false;
        if (resource !== "all" && visit.resourceName !== resource) return false;
        if (status !== "all" && visit.status !== status) return false;
        if (!normalizedSearch) return true;
        return [visit.patientName, referenceForVisit(visit), visit.resourceName]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(normalizedSearch));
      })
      .sort((left, right) => {
        const leftTime = left.slotStartAt ? new Date(left.slotStartAt).getTime() : Infinity;
        const rightTime = right.slotStartAt ? new Date(right.slotStartAt).getTime() : Infinity;
        return leftTime - rightTime;
      });
  }, [kind, resource, scope, search, selectedDate, status, visits]);

  const visiblePatients = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return patients
      .filter((patient) =>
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

  const patientPageCount = Math.max(1, Math.ceil(visiblePatients.length / PAGE_SIZE));
  const pagedPatients = visiblePatients.slice(
    (patientPage - 1) * PAGE_SIZE,
    patientPage * PAGE_SIZE,
  );
  const selectedVisit = visits.find((visit) => visit.id === selectedVisitId) ?? null;
  const selectedPatient = patients.find((patient) => patient.id === selectedPatientId) ?? null;

  function clearFilters() {
    setSearch("");
    setScope("today");
    setKind("all");
    setResource("all");
    setStatus("all");
    setPatientSort("recent");
    setSelectedDate(dateKey(today));
    setWeekStart(startOfWeek(today));
    setPatientPage(1);
  }

  function handleVisitAction(visit: ReceptionVisit) {
    if (visit.status === "APPROVED") {
      void checkIn(visit.id);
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
          <span>{t("visits.eyebrow")}</span>
          <h1>{t("visits.title")}</h1>
          <p>{t("visits.subtitle")}</p>
        </div>
        <small>{t("visits.localTime")}</small>
      </header>

      <div className="visits-tabs" role="tablist" aria-label={t("visits.tabs.label")}>
        <button type="button" role="tab" aria-selected={tab === "appointments"} className={tab === "appointments" ? "active" : ""} onClick={() => { setTab("appointments"); setSearch(""); }}>
          {t("visits.tabs.appointments")}
        </button>
        <button type="button" role="tab" aria-selected={tab === "patients"} className={tab === "patients" ? "active" : ""} onClick={() => { setTab("patients"); setSearch(""); }}>
          {t("visits.tabs.patients")}
        </button>
      </div>

      {tab === "appointments" ? (
        <>
          <section className="visits-date-panel" aria-label={t("visits.calendar.label")}>
            <div className="visits-week-toolbar">
              <button type="button" className="visits-today" onClick={() => { setWeekStart(startOfWeek(today)); setSelectedDate(dateKey(today)); setScope("today"); }}>{t("visits.calendar.today")}</button>
              <button type="button" className="visits-icon-button" aria-label={t("visits.calendar.previousWeek")} onClick={() => setWeekStart((current) => addDays(current, -7))}><ChevronLeft size={17} /></button>
              <span>{formatShortDate(weekDays[0].toISOString(), locale, unscheduled)}–{formatShortDate(weekDays[6].toISOString(), locale, unscheduled)} {weekDays[6].getFullYear()}</span>
              <button type="button" className="visits-icon-button" aria-label={t("visits.calendar.nextWeek")} onClick={() => setWeekStart((current) => addDays(current, 7))}><ChevronRight size={17} /></button>
              <label className="visits-date-picker">
                {t("visits.calendar.pickDate")}
                <input type="date" value={selectedDate} onChange={(event) => { const value = event.target.value; setSelectedDate(value); setWeekStart(startOfWeek(new Date(`${value}T12:00:00`))); setScope("today"); }} />
              </label>
            </div>
            <div className="visits-week-days">
              {weekDays.map((day) => {
                const key = dateKey(day);
                return (
                  <button key={key} type="button" className={selectedDate === key ? "active" : ""} onClick={() => { setSelectedDate(key); setScope("today"); }}>
                    <span>{new Intl.DateTimeFormat(locale, { weekday: "short" }).format(day)}</span>
                    <strong>{day.getDate()}</strong>
                  </button>
                );
              })}
            </div>
            <div className="visits-appointment-filters">
              <label className="visits-search">
                <Search size={16} aria-hidden="true" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("visits.filters.appointmentSearch")} />
              </label>
              <FilterMenu label={t("visits.filters.scopeLabel")} value={scope} onChange={setScope} options={[{ label: t("visits.filters.today"), value: "today" }, { label: t("visits.filters.upcoming"), value: "upcoming" }, { label: t("visits.filters.allAppointments"), value: "all" }, { label: t("visits.filters.history"), value: "history" }]} />
              <FilterMenu label={t("visits.filters.typeLabel")} value={kind} onChange={setKind} options={[{ label: t("visits.filters.allTypes"), value: "all" }, { label: t("visits.filters.consultations"), value: "consultation" }, { label: t("visits.filters.machineBookings"), value: "machine" }]} />
              <FilterMenu label={t("visits.filters.resourceLabel")} value={resource} onChange={setResource} options={[{ label: t("visits.filters.allResources"), value: "all" }, ...resources.map((name) => ({ label: name, value: name }))]} />
              <FilterMenu label={t("visits.filters.statusLabel")} value={status} onChange={setStatus} options={STATUS_OPTIONS.map((option) => ({ label: t(option.labelKey), value: option.value }))} />
              <button type="button" className="visits-clear" onClick={clearFilters}>{t("visits.filters.clear")}</button>
            </div>
          </section>

          <section className="visits-register">
            <header><h2>{t("visits.appointments.title")}</h2><span>{t("visits.appointments.description")}</span></header>
            <div className="visits-table visits-appointments-table">
              <div className="visits-table-head"><span>{t("visits.columns.time")} ↕</span><span>{t("visits.columns.patient")} ↕</span><span>{t("visits.columns.resource")}</span><span>{t("visits.columns.visitType")}</span><span>{t("visits.columns.bookingStatus")}</span><span>{t("visits.columns.arrivalQueue")}</span><span>{t("visits.columns.action")}</span></div>
              <div className="visits-table-body">
                {isLoading ? (
                  <div className="visits-table-state">{t("visits.states.loadingAppointments")}</div>
                ) : errorMessage ? (
                  <div className="visits-table-state error" role="alert"><strong>{t("visits.states.appointmentsError")}</strong><span>{errorMessage}</span><button type="button" onClick={() => void refresh()}>{t("visits.actions.tryAgain")}</button></div>
                ) : visibleVisits.length === 0 ? (
                  <div className="visits-table-state"><strong>{t("visits.states.noAppointments")}</strong><span>{t("visits.states.noAppointmentsDescription")}</span></div>
                ) : visibleVisits.map((visit) => (
                  <div className="visits-table-row" key={visit.id} onClick={() => setSelectedVisitId(visit.id)}>
                    <span className="visits-time"><strong>{formatTime(visit.slotStartAt, locale)}</strong><small>{formatShortDate(visit.slotStartAt, locale, unscheduled)}</small></span>
                    <span className="visits-patient"><strong>{visit.patientName ?? t("visits.fallback.patient")}</strong><small>{referenceForVisit(visit)}</small></span>
                    <span>{visit.resourceName ?? t("visits.fallback.unassigned")}</span>
                    <span>{t(`visits.visitType.${visit.type.toLowerCase()}`, { defaultValue: visit.type })}</span>
                    <span><em className={`visits-status ${visit.status.toLowerCase().replaceAll("_", "-")}`}>{t(`visits.status.${visit.status}`)}</em></span>
                    <span className="visits-muted">{t(arrivalKeyForStatus(visit.status))}</span>
                    <span><button type="button" className={visit.status === "APPROVED" ? "primary" : ""} disabled={checkingInId === visit.id} onClick={(event) => { event.stopPropagation(); handleVisitAction(visit); }}>{checkingInId === visit.id ? t("visits.actions.checkingIn") : t(actionKeyForStatus(visit.status))}</button></span>
                  </div>
                ))}
              </div>
            </div>
            <footer>{t("visits.authorizedRecords")}</footer>
          </section>
        </>
      ) : (
        <>
          <section className="visits-patient-toolbar">
            <label className="visits-search"><Search size={16} aria-hidden="true" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPatientPage(1); }} placeholder={t("visits.filters.patientSearch")} /></label>
            <FilterMenu label={t("visits.filters.sortPatients")} value={patientSort} onChange={(value) => { setPatientSort(value); setPatientPage(1); }} options={[{ label: t("visits.filters.recentActivity"), value: "recent" }, { label: t("visits.filters.patientName"), value: "name" }]} />
            <button type="button" className="visits-clear" onClick={clearFilters}>{t("visits.filters.clearShort")}</button>
          </section>

          <section className="visits-register">
            <header><h2>{t("visits.patients.title")}</h2><span>{t("visits.patients.description")}</span></header>
            <div className="visits-table visits-patients-table">
              <div className="visits-table-head"><span>{t("visits.columns.patient")}</span><span>{t("visits.columns.contact")}</span><span>{t("visits.columns.appointments")}</span><span>{t("visits.columns.nextVisit")}</span><span>{t("visits.columns.latestActivity")}</span><span>{t("visits.columns.action")}</span></div>
              <div className="visits-table-body">
                {isLoading ? (
                  <div className="visits-table-state">{t("visits.states.loadingPatients")}</div>
                ) : errorMessage ? (
                  <div className="visits-table-state error" role="alert"><strong>{t("visits.states.patientsError")}</strong><span>{errorMessage}</span><button type="button" onClick={() => void refresh()}>{t("visits.actions.tryAgain")}</button></div>
                ) : pagedPatients.length === 0 ? (
                  <div className="visits-table-state"><strong>{t("visits.states.noPatients")}</strong><span>{t("visits.states.noPatientsDescription")}</span></div>
                ) : pagedPatients.map((patient) => (
                  <div className="visits-table-row" key={patient.id} onClick={() => setSelectedPatientId(patient.id)}>
                    <span className="visits-patient-with-avatar"><i>{initials(patient.name)}</i><span><strong>{patient.name}</strong><small>{patient.reference}</small></span></span>
                    <span>{patient.contact ?? "—"}</span>
                    <span><strong>{patient.appointments.length}</strong></span>
                    <span>{patient.nextVisit ? `${formatTime(patient.nextVisit.slotStartAt, locale)} · ${formatShortDate(patient.nextVisit.slotStartAt, locale, unscheduled)}` : "—"}</span>
                    <span>{t(`visits.status.${patient.latestActivity}`)}</span>
                    <span><button type="button" onClick={(event) => { event.stopPropagation(); setSelectedPatientId(patient.id); }}>{t("visits.actions.viewPatient")}</button></span>
                  </div>
                ))}
              </div>
            </div>
            <footer className="visits-pagination"><span>{t("visits.authorizedRecords")}</span><button type="button" aria-label={t("visits.pagination.previous")} disabled={patientPage === 1} onClick={() => setPatientPage((page) => page - 1)}><ChevronLeft size={16} /></button><strong>{t("visits.pagination.page", { current: patientPage, total: patientPageCount })}</strong><button type="button" aria-label={t("visits.pagination.next")} disabled={patientPage === patientPageCount} onClick={() => setPatientPage((page) => page + 1)}><ChevronRight size={16} /></button></footer>
          </section>
        </>
      )}

      {actionError && <div className="visits-action-error" role="alert">{actionError}</div>}

      {selectedVisit && <VisitInspector visit={selectedVisit} loadDetails={loadDetails} onClose={() => setSelectedVisitId(null)} onOpenPatient={(patientId) => { setSelectedVisitId(null); setTab("patients"); setSelectedPatientId(patientId); }} />}
      {selectedPatient && <PatientInspector patient={selectedPatient} onClose={() => setSelectedPatientId(null)} onOpenVisit={(bookingId) => { setSelectedPatientId(null); setSelectedVisitId(bookingId); }} />}
    </section>
  );
}
