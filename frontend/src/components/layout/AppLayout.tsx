import { useLocation } from "react-router";
import { useAuth } from "../../auth/AuthContext";
import { DoctorLayout } from "./DoctorLayout";
import { AppShell } from "./AppShell";
import { AdminLayout } from "./AdminLayout";

export function AppLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  if (pathname.startsWith("/admin")) return <AdminLayout />;
  if (user?.roles.includes("doctor")) return <DoctorLayout />;
  return <AppShell role="patient" />;
}
