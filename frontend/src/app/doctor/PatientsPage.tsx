import { useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useLoad } from "./useLoad";
import type { Patient } from "./types";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";

export default function PatientsPage() {
  const { t, i18n } = useTranslation();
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
    <section>
      <h1>{t("doctor.myPatients")}</h1>
      <form
        className="workspace-actions"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(input);
        }}
      >
        <label>
          {t("doctor.searchName")}{" "}
          <input
            value={input}
            maxLength={100}
            onChange={(event) => setInput(event.target.value)}
          />
        </label>
        <SButton type="submit">{t("common.search")}</SButton>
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
        <ul className="workspace-list">
          {data.map((patient) => (
            <li key={patient.id}>
              <Link to={`/doctor/patients/${patient.id}`}>
                {patient.fullName}
              </Link>
              <span>
                {t("doctor.lastVisit")}:{" "}
                {patient.lastVisitLocal
                  ? new Date(`${patient.lastVisitLocal}Z`).toLocaleDateString(
                      i18n.language,
                      { timeZone: "UTC" },
                    )
                  : "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
