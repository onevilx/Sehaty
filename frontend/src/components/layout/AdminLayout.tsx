import { createContext, useContext } from "react";
import { useLoad } from "../../hooks/useLoad";
import type { Clinic } from "../../app/admin/shared/clinic.types";
import { AppShell } from "./AppShell";

type ClinicState = ReturnType<typeof useLoad<Clinic>>;
const AdminClinicContext = createContext<ClinicState | null>(null);

export function useAdminClinic() {
  const context = useContext(AdminClinicContext);
  if (!context) throw new Error("Admin clinic context is missing");
  return context;
}

export function AdminLayout() {
  const clinic = useLoad<Clinic>("/clinic");
  return (
    <AdminClinicContext.Provider value={clinic}>
      <AppShell role="admin" clinic={clinic.data?.name} />
    </AdminClinicContext.Provider>
  );
}

