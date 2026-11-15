import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthenticatedRequest } from "../api/useAuthenticatedRequest";

/** Load an authenticated API response and expose loading, error, and refresh state. */
export function useLoad<T>(path: string) {
  const request = useAuthenticatedRequest();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    setError(false);

    try {
      const result = await request<T>(path);

      // A previous request must not overwrite a newer response or an unmounted page.
      if (current === generation.current) setData(result);
    } catch {
      if (current === generation.current) setError(true);
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [request, path]);

  useEffect(() => {
    setData(null);
    void reload();

    return () => {
      generation.current++;
    };
  }, [reload]);

  return { data, loading, error, reload };
}
