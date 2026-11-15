import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import type { ClinicMember, Resource } from "../shared/clinic.types";
import { loadClinicResources } from "../catalog/loadClinicResources";

export interface StaffSnapshot {
  members: ClinicMember[];
  // null is unknown, never equivalent to an empty resource list.
  resources: Resource[] | null;
}
export function useClinicStaff(clinicId?: string) {
  const request = useAuthenticatedRequest();
  const [data, setData] = useState<StaffSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const generation = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const reload = useCallback(async (): Promise<StaffSnapshot | null> => {
    if (!clinicId) return null;
    const current = ++generation.current;
    pending.current?.abort();
    const abort = new AbortController();
    pending.current = abort;
    setLoading(true);
    setError(null);
    const [members, resources] = await Promise.allSettled([
      request<ClinicMember[]>("/clinic/members", { signal: abort.signal }),
      loadClinicResources(request, clinicId, abort.signal),
    ]);
    if (current !== generation.current || abort.signal.aborted) return null;
    setLoading(false);
    if (members.status === "rejected") {
      setError(members.reason);
      return null;
    }
    const snapshot = {
      members: members.value,
      resources: resources.status === "fulfilled" ? resources.value : null,
    };
    setData(snapshot);
    return snapshot;
  }, [request, clinicId]);
  useEffect(() => {
    setData(null);
    void reload();
    return () => {
      generation.current++;
      pending.current?.abort();
    };
  }, [reload]);
  return { data, loading, error, reload };
}
export type ClinicStaffState = ReturnType<typeof useClinicStaff>;

export function linkedResources(snapshot: StaffSnapshot, userId: string) {
  return (
    snapshot.resources?.filter(
      (resource) => resource.type === "DOCTOR" && resource.userId === userId,
    ) ?? []
  );
}
