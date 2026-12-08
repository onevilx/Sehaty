import { useLocation } from "react-router";
import { ReceptionLayout } from "../../app/reception/ReceptionLayout";
import { useAuth } from "../../auth/AuthContext";
import { getWorkspaceRoleForPath } from "../../auth/role-routing";
import { DoctorLayout } from "./DoctorLayout";
import { AppShell } from "./AppShell";
import { AdminLayout } from "./AdminLayout";

export function AppLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();

  const workspaceRole = getWorkspaceRoleForPath(user?.roles ?? [], pathname);

  if (workspaceRole === "admin") return <AdminLayout />;
  if (workspaceRole === "receptionist") return <ReceptionLayout />;
  if (workspaceRole === "doctor") return <DoctorLayout />;
  return <AppShell role="patient" />;
}

