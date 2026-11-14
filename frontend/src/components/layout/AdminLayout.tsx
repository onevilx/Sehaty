import { useLoad } from "../../app/doctor/useLoad";
import { AppShell } from "./AppShell";

export function AdminLayout() {
  const { data } = useLoad<{ name: string }>("/clinic");
  return <AppShell role="admin" clinic={data?.name} />;
}
