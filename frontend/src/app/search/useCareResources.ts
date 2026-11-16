import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import type {
  ResourceResults,
  ResourceSort,
  ResourceTypeFilter,
} from "./search-types";

const PAGE_SIZE = 10;

interface ResourceFilters {
  query: string;
  type: ResourceTypeFilter;
  sort: ResourceSort;
  page: number;
}

interface ResourceState {
  key: string;
  result: ResourceResults | null;
  error: boolean;
}

/** Only reads the catalog. Selecting a resource never claims a Slot hold. */
export function useCareResources({ query, type, sort, page }: ResourceFilters) {
  const request = useAuthenticatedRequest();
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<ResourceState | null>(null);
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
    sort,
  });
  if (query) params.set("q", query);
  if (type) params.set("type", type);
  const path = `/resources?${params.toString()}`;
  const key = `${path}:${retry}`;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setState(null);

    void request<ResourceResults>(path, { signal: controller.signal })
      .then((result) => {
        if (active) setState({ key, result, error: false });
      })
      .catch(() => {
        if (active) setState({ key, result: null, error: true });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [request, path, key]);

  // Never show an older response under the newly selected filter labels.
  const current = state?.key === key ? state : null;
  return {
    result: current?.result ?? null,
    loading: current === null,
    error: current?.error ?? false,
    retry: () => setRetry((value) => value + 1),
    pageSize: PAGE_SIZE,
  };
}
