import { useLoad } from "../../app/doctor/useLoad";
import type { DayBoard } from "../../app/doctor/types";
import { AppShell } from "./AppShell";

export function DoctorLayout() {
  const { data } = useLoad<DayBoard>("/doctor/day");
  return <AppShell role="doctor" clinic={data?.clinic?.name} />;
}

