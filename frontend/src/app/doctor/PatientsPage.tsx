import { useId, useState } from "react";
import { Link } from "react-router";
import { ChevronRight, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLoad } from "../../hooks/useLoad";
import type { Patient } from "./types";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
import { FormField, SInput } from "../../components/ui/FormField";
import { SAvatar } from "../../components/ui/SAvatar";

export default function PatientsPage() {
  const { t, i18n } = useTranslation();
  const searchId = useId();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const { data, loading, error, reload } = useLoad<
    (Patient & {
      lastVisit: string | null;
      lastVisitLocal: string | null;
      timezone: string | null;
    })[]
  >(`/doctor/patients?q=${encodeURIComponent(search)}`);
  return (
    <section className="doctor-page">
      <header className="doctor-page-heading">
        <h1>{t("doctor.myPatients")}</h1>
        <p>{t("doctor.patientsHelp")}</p>
      </header>
      <form
        className="doctor-patient-search"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(input);
        }}
      >
        <FormField label={t("doctor.searchName")} htmlFor={searchId}>
          <SInput
            id={searchId}
            type="search"
            value={input}
            maxLength={100}
            onChange={(event) => setInput(event.target.value)}
            style={{ borderRadius: 8, background: "var(--color-surface)" }}
          />
        </FormField>
        <SButton type="submit" icon={<Search size={16} aria-hidden="true" />}>
          {t("common.search")}
        </SButton>
      </form>
      {loading ? (
        <InlineState type="loading" title={t("common.loading")} />
      ) : error ? (
        <InlineState
          type="error"
          title={t("common.error")}
          message={t("common.requestFailed")}
          action={{ label: t("common.retry"), onClick: () => void reload() }}
        />
      ) : !data?.length ? (
        <InlineState type="empty" title={t("doctor.noPatients")} message="" />
      ) : (
        <ul className="doctor-patient-list">
          {data.map((patient) => (
            <li key={patient.id}>
              <Link
                className="doctor-patient-row"
                to={`/doctor/patients/${patient.id}`}
                aria-label={patient.fullName}
                aria-describedby={`${searchId}-${patient.id}`}
              >
                <SAvatar
                  initials={patient.fullName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join("")}
                  src={patient.avatarUrl}
                  size={40}
                />
                <strong className="doctor-patient-name">
                  {patient.fullName}
                </strong>
                <span
                  className="doctor-patient-last-visit"
                  id={`${searchId}-${patient.id}`}
                >
                  <small>{t("doctor.lastVisit")}</small>
                  {patient.lastVisitLocal ? (
                    <time dateTime={patient.lastVisitLocal.slice(0, 10)}>
                      {new Date(
                        `${patient.lastVisitLocal}Z`,
                      ).toLocaleDateString(i18n.language, {
                        timeZone: "UTC",
                        dateStyle: "medium",
                      })}
                    </time>
                  ) : (
                    <span>{t("doctor.noCompletedVisit")}</span>
                  )}
                </span>
                <ChevronRight
                  size={18}
                  className="doctor-row-arrow"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
