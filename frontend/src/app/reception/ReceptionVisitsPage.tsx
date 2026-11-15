import { useMemo, useState } from "react";
import {
  ChevronDown,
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
const STATUS_OPTIONS: Array<{ label: string; value: VisitBookingStatus | "all" }> = [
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

function dateKey(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Africa/Casablanca",
  }).format(date);
}

function formatTime(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

function formatShortDate(value: string | null) {
  if (!value) return "Unscheduled";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

function humanize(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

function referenceForVisit(visit: ReceptionVisit) {
  return `SH-${visit.id.replaceAll("-", "").slice(0, 4).toUpperCase()}`;
}

function actionForStatus(status: VisitBookingStatus) {
  if (status === "APPROVED") return "Check in";
  if (status === "SUBMITTED" || status === "IN_REVIEW") return "Open review";
  if (status === "IN_QUEUE") return "View queue";
  return "View details";
}

function appointmentArrival(status: VisitBookingStatus) {
  if (status === "IN_QUEUE") return "Waiting";
  if (status === "IN_PROGRESS") return "In progress";
  if (status === "DONE") return "Completed";
  return "Not checked in";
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
  const navigate = useNavigate();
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
        name: ordered[0]?.patientName ?? "Patient",
        reference: `PT-${String(index + 1).padStart(4, "0")}`,
        contact: null,
        appointments: ordered,
        nextVisit: upcoming,
        latestActivity: ordered[0].status,
      };
    });
  }, [visits]);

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
          <span>RECEPTION OPERATIONS</span>
          <h1>Visits &amp; Patients</h1>
          <p>Find appointments and access patient information.</p>
        </div>
        <small>Clinic local time</small>
      </header>

      <div className="visits-tabs" role="tablist" aria-label="Visits and patients">
        <button type="button" role="tab" aria-selected={tab === "appointments"} className={tab === "appointments" ? "active" : ""} onClick={() => { setTab("appointments"); setSearch(""); }}>
          Appointments
        </button>
        <button type="button" role="tab" aria-selected={tab === "patients"} className={tab === "patients" ? "active" : ""} onClick={() => { setTab("patients"); setSearch(""); }}>
          Patients
        </button>
      </div>

      {tab === "appointments" ? (
        <>
          <section className="visits-date-panel" aria-label="Appointment dates">
            <div className="visits-week-toolbar">
              <button type="button" className="visits-today" onClick={() => { setWeekStart(startOfWeek(today)); setSelectedDate(dateKey(today)); setScope("today"); }}>Today</button>
              <button type="button" className="visits-icon-button" aria-label="Previous week" onClick={() => setWeekStart((current) => addDays(current, -7))}><ChevronLeft size={17} /></button>
              <span>{formatShortDate(weekDays[0].toISOString())}–{formatShortDate(weekDays[6].toISOString())} {weekDays[6].getFullYear()}</span>
              <button type="button" className="visits-icon-button" aria-label="Next week" onClick={() => setWeekStart((current) => addDays(current, 7))}><ChevronRight size={17} /></button>
              <label className="visits-date-picker">
                Pick a date
                <input type="date" value={selectedDate} onChange={(event) => { const value = event.target.value; setSelectedDate(value); setWeekStart(startOfWeek(new Date(`${value}T12:00:00`))); setScope("today"); }} />
              </label>
            </div>
            <div className="visits-week-days">
              {weekDays.map((day) => {
                const key = dateKey(day);
                return (
                  <button key={key} type="button" className={selectedDate === key ? "active" : ""} onClick={() => { setSelectedDate(key); setScope("today"); }}>
                    <span>{new Intl.DateTimeFormat("en-GB", { weekday: "short" }).format(day)}</span>
                    <strong>{day.getDate()}</strong>
                  </button>
                );
              })}
            </div>
            <div className="visits-appointment-filters">
              <label className="visits-search">
                <Search size={16} aria-hidden="true" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Patient name or booking reference" />
              </label>
              <FilterMenu label="Appointment scope" value={scope} onChange={setScope} options={[{ label: "Today", value: "today" }, { label: "Upcoming", value: "upcoming" }, { label: "All appointments", value: "all" }, { label: "History", value: "history" }]} />
              <FilterMenu label="Visit type" value={kind} onChange={setKind} options={[{ label: "All types", value: "all" }, { label: "Consultations", value: "consultation" }, { label: "Machine bookings", value: "machine" }]} />
              <FilterMenu label="Resource" value={resource} onChange={setResource} options={[{ label: "All resources", value: "all" }, ...resources.map((name) => ({ label: name, value: name }))]} />
              <FilterMenu label="Booking status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
              <button type="button" className="visits-clear" onClick={clearFilters}>Clear filters</button>
            </div>
          </section>

          <section className="visits-register">
            <header><h2>Appointment register</h2><span>Booking and arrival tracked separately</span></header>
            <div className="visits-table visits-appointments-table">
              <div className="visits-table-head"><span>Time ↕</span><span>Patient ↕</span><span>Resource</span><span>Visit type</span><span>Booking status</span><span>Arrival / Queue</span><span>Action</span></div>
              <div className="visits-table-body">
                {isLoading ? (
                  <div className="visits-table-state">Loading appointments…</div>
                ) : errorMessage ? (
                  <div className="visits-table-state error" role="alert"><strong>Appointments could not be loaded</strong><span>{errorMessage}</span><button type="button" onClick={() => void refresh()}>Try again</button></div>
                ) : visibleVisits.length === 0 ? (
                  <div className="visits-table-state"><strong>No appointments found</strong><span>Try another date or clear the filters.</span></div>
                ) : visibleVisits.map((visit) => (
                  <div className="visits-table-row" key={visit.id} onClick={() => setSelectedVisitId(visit.id)}>
                    <span className="visits-time"><strong>{formatTime(visit.slotStartAt)}</strong><small>{formatShortDate(visit.slotStartAt)}</small></span>
                    <span className="visits-patient"><strong>{visit.patientName ?? "Patient"}</strong><small>{referenceForVisit(visit)}</small></span>
                    <span>{visit.resourceName ?? "Unassigned"}</span>
                    <span>{humanize(visit.type)}</span>
                    <span><em className={`visits-status ${visit.status.toLowerCase().replaceAll("_", "-")}`}>{humanize(visit.status)}</em></span>
                    <span className="visits-muted">{appointmentArrival(visit.status)}</span>
                    <span><button type="button" className={visit.status === "APPROVED" ? "primary" : ""} disabled={checkingInId === visit.id} onClick={(event) => { event.stopPropagation(); handleVisitAction(visit); }}>{checkingInId === visit.id ? "Checking in…" : actionForStatus(visit.status)}</button></span>
                  </div>
                ))}
              </div>
            </div>
            <footer>Authorized clinic records · Maârif Medical</footer>
          </section>
        </>
      ) : (
        <>
          <section className="visits-patient-toolbar">
            <label className="visits-search"><Search size={16} aria-hidden="true" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPatientPage(1); }} placeholder="Name, contact or patient reference" /></label>
            <FilterMenu label="Sort patients" value={patientSort} onChange={(value) => { setPatientSort(value); setPatientPage(1); }} options={[{ label: "Recent activity", value: "recent" }, { label: "Patient name", value: "name" }]} />
            <button type="button" className="visits-clear" onClick={clearFilters}>Clear</button>
          </section>

          <section className="visits-register">
            <header><h2>Patient directory</h2><span>One record per patient</span></header>
            <div className="visits-table visits-patients-table">
              <div className="visits-table-head"><span>Patient</span><span>Contact</span><span>Appointments</span><span>Next visit</span><span>Latest activity</span><span>Action</span></div>
              <div className="visits-table-body">
                {isLoading ? (
                  <div className="visits-table-state">Loading patient directory…</div>
                ) : errorMessage ? (
                  <div className="visits-table-state error" role="alert"><strong>Patients could not be loaded</strong><span>{errorMessage}</span><button type="button" onClick={() => void refresh()}>Try again</button></div>
                ) : pagedPatients.length === 0 ? (
                  <div className="visits-table-state"><strong>No patients found</strong><span>Try another name or clear the search.</span></div>
                ) : pagedPatients.map((patient) => (
                  <div className="visits-table-row" key={patient.id} onClick={() => setSelectedPatientId(patient.id)}>
                    <span className="visits-patient-with-avatar"><i>{initials(patient.name)}</i><span><strong>{patient.name}</strong><small>{patient.reference}</small></span></span>
                    <span>{patient.contact ?? "—"}</span>
                    <span><strong>{patient.appointments.length}</strong></span>
                    <span>{patient.nextVisit ? `${formatTime(patient.nextVisit.slotStartAt)} · ${formatShortDate(patient.nextVisit.slotStartAt)}` : "—"}</span>
                    <span>{humanize(patient.latestActivity)}</span>
                    <span><button type="button" onClick={(event) => { event.stopPropagation(); setSelectedPatientId(patient.id); }}>View patient</button></span>
                  </div>
                ))}
              </div>
            </div>
            <footer className="visits-pagination"><span>Authorized clinic records · Maârif Medical</span><button type="button" aria-label="Previous patient page" disabled={patientPage === 1} onClick={() => setPatientPage((page) => page - 1)}><ChevronLeft size={16} /></button><strong>Page {patientPage} of {patientPageCount}</strong><button type="button" aria-label="Next patient page" disabled={patientPage === patientPageCount} onClick={() => setPatientPage((page) => page + 1)}><ChevronRight size={16} /></button></footer>
          </section>
        </>
      )}

      {actionError && <div className="visits-action-error" role="alert">{actionError}</div>}

      {selectedVisit && <VisitInspector visit={selectedVisit} loadDetails={loadDetails} onClose={() => setSelectedVisitId(null)} onOpenPatient={(patientId) => { setSelectedVisitId(null); setTab("patients"); setSelectedPatientId(patientId); }} />}
      {selectedPatient && <PatientInspector patient={selectedPatient} onClose={() => setSelectedPatientId(null)} onOpenVisit={(bookingId) => { setSelectedPatientId(null); setSelectedVisitId(bookingId); }} />}
    </section>
  );
}
