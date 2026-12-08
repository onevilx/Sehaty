import { createContext, useContext } from "react";

export interface ReceptionClinic {
  id: string;
  name: string;
  timezone: string;
}

export const ReceptionClinicContext = createContext<ReceptionClinic | null>(
  null,
);

export function useReceptionClinic() {
  return useContext(ReceptionClinicContext);
}

