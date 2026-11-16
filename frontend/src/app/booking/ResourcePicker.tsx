import { usePatientTranslation, patientMessage } from "../../i18n/patient";
import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { FormField } from "../../components/ui/FormField";
import { SButton } from "../../components/ui/SButton";
import type { Resource } from "./booking-types";

interface ResourcePickerProps {
  onSelect: (id: string) => void;
}

export default function ResourcePicker({ onSelect }: ResourcePickerProps) {
  const { text } = usePatientTranslation();

  const request = useAuthenticatedRequest();
  const [resources, setResources] = useState<Resource[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setBusy(true);
    setError(null);
    void request<{ items: Resource[]; total: number }>(
      `/resources?status=ONLINE&page=${page}&pageSize=20`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (active) {
          setResources((previous) => [
            ...new Map(
              [...previous, ...result.items].map((resource) => [
                resource.id,
                resource,
              ]),
            ).values(),
          ]);
          setTotal(result.total);
        }
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : text("Resources could not be loaded."),
          );
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [request, page, retry]);
  return (
    <section className="booking-resource-picker">
      <h2>{text("Choose a doctor or medical machine")}</h2>
      <p>{text("Select a resource to view its weekly availability.")}</p>
      {error && (
        <div role="alert">
          <p>{patientMessage(error)}</p>
          <SButton
            variant="secondary"
            onClick={() => setRetry((value) => value + 1)}
          >
            {text("Retry resources")}
          </SButton>
        </div>
      )}
      <FormField label={text("Resource")} htmlFor="booking-resource">
        <select
          id="booking-resource"
          defaultValue=""
          disabled={busy}
          onChange={(event) => {
            if (event.target.value) onSelect(event.target.value);
          }}
        >
          <option value="">{text("Select a resource")}</option>
          {resources.map((resource) => (
            <option key={resource.id} value={resource.id}>
              {resource.name} ·{" "}
              {resource.type === "DOCTOR" ? text("Doctor") : text("Machine")}
            </option>
          ))}
        </select>
      </FormField>
      {busy && <p role="status">{text("Loading resources…")}</p>}
      {!busy && !error && resources.length === 0 && (
        <p>{text("No online resources are available yet.")}</p>
      )}
      {resources.length < total && (
        <SButton
          variant="secondary"
          disabled={busy}
          onClick={() => setPage((value) => value + 1)}
        >
          {text("Load more resources")}
        </SButton>
      )}
    </section>
  );
}
