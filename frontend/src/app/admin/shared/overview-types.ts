export interface OverviewResource {
  id: string;
  name: string;
  avatarUrl?: string | null;
  type: "DOCTOR" | "MACHINE";
  status:
    "ONLINE" | "OFFLINE" | "PAUSED" | "MAINTENANCE" | "BROKEN" | "RETIRED";
}

export interface OperationsData {
  clinic: { id: string; name: string; timezone: string };
  date: string;
  capturedAt: string;
  modules: { bookings: boolean; queue: boolean; capacity: boolean };
  bookingsToday: number | null;
  patientsWaiting: number | null;
  averageWaitMin: number | null;
  completedVisits: number | null;
  flow: Record<
    "scheduled" | "waiting" | "called" | "inService" | "completed",
    number | null
  >;
  resources: (OverviewResource & {
    booked: number | null;
    capacity: number | null;
    inService: number | null;
  })[];
}

export interface AnalyticsResource extends OverviewResource {
  totalBookings: number;
  completedVisits: number;
  averageWaitMin: number | null;
}

export interface AnalyticsData {
  clinic: { id: string; name: string; timezone: string };
  range: "7" | "30" | "custom";
  from: string;
  to: string;
  resourceId: string | null;
  resourceOptions: OverviewResource[];
  totalBookings: number;
  completedVisits: number;
  averageWaitMin: number | null;
  waitHistoryAvailable: boolean;
  series: { from: string; to: string; bookings: number }[];
  resources: AnalyticsResource[];
  outcomes: Record<"completed" | "cancelled" | "rejected" | "pending", number>;
}

