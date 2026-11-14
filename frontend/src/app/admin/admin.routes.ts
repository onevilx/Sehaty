import type { RouteObject } from "react-router";

import AnalyticsPage from "./analytics/AnalyticsPage";
import ClinicSettingsPage from "./clinic-settings/ClinicSettingsPage";
import OperationsPage from "./operations/OperationsPage";
import RolesPage from "./roles/RolesPage";
import UsersPage from "./users/UsersPage";

// The main router applies authentication, the Admin role guard, and AdminLayout.
export const adminRoutes: RouteObject[] = [
  { path: "/admin", Component: OperationsPage },
  { path: "/admin/analytics", Component: AnalyticsPage },
  { path: "/admin/users", Component: UsersPage },
  { path: "/admin/roles", Component: RolesPage },
  {
    path: "/admin/organizations",
    lazy: async () => ({
      Component: (await import("./staff/ClinicStaffPage")).default,
    }),
  },
  {
    path: "/admin/resources",
    lazy: async () => ({
      Component: (await import("./catalog/ResourceCatalogPage")).default,
    }),
  },
  {
    path: "/admin/schedules",
    lazy: async () => ({
      Component: (await import("./schedules/ScheduleSlotsPage")).default,
    }),
  },
  { path: "/admin/settings", Component: ClinicSettingsPage },
];
