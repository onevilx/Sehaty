import { useAuth } from "../../../auth/AuthContext";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import type { ClinicMember, Resource } from "../shared/clinic.types";
import { loadClinicResources } from "./loadClinicResources";

export type ResourceInput = Pick<
  Resource,
  "name" | "type" | "status" | "avgServiceMin"
> & { userId?: string | null };

export function useResourceCatalog(clinicId: string) {
  const request = useAuthenticatedRequest();
  const { hasPermission } = useAuth();
  const canReadMembers = hasPermission("read", "clinic_member");
  const [data, setData] = useState<{
    resources: Resource[];
    members: ClinicMember[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const generation = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    const current = ++generation.current;
    pending.current?.abort();
    const abort = new AbortController();
    pending.current = abort;
    setLoading(true);
    setError(false);
    try {
      // The list endpoint excludes retired records by default and has no clinic filter.
      // Collect both sets before deriving clinic counts or applying local filters.
      const [resources, members] = await Promise.all([
        loadClinicResources(request, clinicId, abort.signal),
        canReadMembers
          ? request<ClinicMember[]>("/clinic/members", { signal: abort.signal })
          : Promise.resolve([] as ClinicMember[]),
      ]);
      if (generation.current !== current || abort.signal.aborted) return false;
      setData({
        resources,
        members,
      });
      return true;
    } catch {
      if (generation.current === current && !abort.signal.aborted)
        setError(true);
      return false;
    } finally {
      if (generation.current === current && !abort.signal.aborted)
        setLoading(false);
    }
  }, [clinicId, request, canReadMembers]);
  useEffect(() => {
    setData(null);
    void reload();
    return () => {
      generation.current++;
      pending.current?.abort();
    };
  }, [reload]);

  async function save(id: string | undefined, input: Partial<ResourceInput>) {
    const resource = await request<Resource>(
      id ? `/resources/${encodeURIComponent(id)}` : "/resources",
      {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(id ? input : { ...input, clinicId }),
      },
    );
    generation.current++;
    pending.current?.abort();
    setLoading(false);
    // A successful response is authoritative; keep it even if a later refresh fails.
    setData(
      (previous) =>
        previous && {
          ...previous,
          resources: [
            ...previous.resources.filter((item) => item.id !== resource.id),
            resource,
          ],
        },
    );
    return resource;
  }
  async function retire(id: string) {
    const resource = await request<Resource>(
      `/resources/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
    generation.current++;
    pending.current?.abort();
    setLoading(false);
    setData(
      (previous) =>
        previous && {
          ...previous,
          resources: previous.resources.map((item) =>
            item.id === id ? resource : item,
          ),
        },
    );
  }
  return { data, loading, error, reload, save, retire };
}
