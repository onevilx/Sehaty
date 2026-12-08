import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";

interface ClinicLocation {
  name: string;
  address: string | null;
}

export function useDashboardClinic(resourceId: string | undefined) {
  const request = useAuthenticatedRequest();
  const [location, setLocation] = useState<ClinicLocation | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLocation(null);
    if (!resourceId) return;

    void Promise.all([
      request<{ clinicId: string }>(
        `/resources/${encodeURIComponent(resourceId)}`,
        { signal: controller.signal },
      ),
      request<ClinicLocation & { id: string }>("/clinic", {
        signal: controller.signal,
      }),
    ])
      .then(([resource, clinic]) => {
        if (active && resource.clinicId === clinic.id) setLocation(clinic);
      })
      .catch(() => {

      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [resourceId, request]);

  return location;
}

