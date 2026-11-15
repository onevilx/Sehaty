import type { Resource, ResourceList } from "../shared/clinic.types";

// The public list excludes retired resources and does not support a clinic filter.
// Read both complete streams before deriving any assignment information.
export async function loadClinicResources(
  request: <T>(path: string, options?: RequestInit) => Promise<T>,
  clinicId: string,
  signal?: AbortSignal,
): Promise<Resource[]> {
  async function collect(retired: boolean) {
    const items: Resource[] = [];
    for (let page = 1; ; page++) {
      const query = new URLSearchParams({
        sort: "name",
        page: String(page),
        pageSize: "100",
      });
      if (retired) query.set("status", "RETIRED");
      const response = await request<ResourceList>(`/resources?${query}`, {
        signal,
      });
      items.push(
        ...response.items.filter((resource) => resource.clinicId === clinicId),
      );
      if (response.page * response.pageSize >= response.total) return items;
    }
  }
  const [active, retired] = await Promise.all([collect(false), collect(true)]);
  return [
    ...new Map(
      [...active, ...retired].map((resource) => [resource.id, resource]),
    ).values(),
  ];
}
