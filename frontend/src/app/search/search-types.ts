export type ResourceTypeFilter = "" | "DOCTOR" | "MACHINE";
export type ResourceSort = "name" | "avgServiceMin";

export interface CareResource {
  id: string;
  clinicId: string;
  name: string;
  avatarUrl?: string | null;
  type: "DOCTOR" | "MACHINE";
  status: string;
  avgServiceMin: number;
}

export interface ResourceResults {
  items: CareResource[];
  total: number;
  page: number;
  pageSize: number;
}

