import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import type { AdminUserListItem, AdminUsersResponse } from "./users.types";

// The list endpoint provides only q/page/pageSize. Read every API page so the
// directory's filters and sorting cover all users, rather than just one page.
export function useUsersDirectory() {
  const request = useAuthenticatedRequest();
  const [data, setData] = useState<AdminUserListItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    void (async () => {
      const users = new Map<string, AdminUserListItem>();
      let page = 1;
      while (!controller.signal.aborted) {
        const response = await request<AdminUsersResponse>(
          `/admin/users?page=${page}&pageSize=100`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        for (const user of response.items) users.set(user.id, user);
        if (page * response.pageSize >= response.total) {
          setData([...users.values()]);
          return;
        }
        if (!response.items.length || response.pageSize <= 0)
          throw new Error("Incomplete directory");
        page++;
      }
    })()
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [request, version]);
  return {
    data,
    loading,
    error,
    reload: () => setVersion((value) => value + 1),
  };
}
