import type { AppLocale } from "../../../auth/types";
import type { Clinic } from "../shared/clinic.types";

export interface ClinicSettings extends Clinic {
  address: string | null;
  phone: string | null;
  contactEmail: string | null;
  defaultLanguage: AppLocale;
}
export type ClinicDraft = Record<
  | "name"
  | "address"
  | "phone"
  | "contactEmail"
  | "timezone"
  | "defaultLanguage",
  string
>;
export type ClinicPatch = Partial<Omit<ClinicSettings, "id">>;
export type ClinicField = keyof ClinicDraft;

