import type { AppLocale } from "../../../auth/types";
import { LANGUAGES } from "../../../i18n/languages";
import type {
  ClinicDraft,
  ClinicField,
  ClinicPatch,
  ClinicSettings,
} from "./clinic-settings.types";

export function toDraft(clinic: ClinicSettings): ClinicDraft {
  return {
    name: clinic.name,
    address: clinic.address ?? "",
    phone: clinic.phone ?? "",
    contactEmail: clinic.contactEmail ?? "",
    timezone: clinic.timezone,
    defaultLanguage: clinic.defaultLanguage,
  };
}
export function normalize(draft: ClinicDraft): Omit<ClinicSettings, "id"> {
  return {
    name: draft.name.trim(),
    address: draft.address.trim() || null,
    phone: draft.phone.trim() || null,
    contactEmail: draft.contactEmail.trim() || null,
    timezone: draft.timezone,
    defaultLanguage: draft.defaultLanguage as AppLocale,
  };
}
export function changedFields(
  saved: ClinicSettings,
  draft: ClinicDraft,
): ClinicPatch {
  const original = normalize(toDraft(saved));
  return Object.fromEntries(
    Object.entries(normalize(draft)).filter(
      ([key, value]) => original[key as ClinicField] !== value,
    ),
  );
}
export function validTimezone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone }).format();
    return Boolean(zone);
  } catch {
    return false;
  }
}
export function validateClinic(
  draft: ClinicDraft,
): Partial<Record<ClinicField, string>> {
  const errors: Partial<Record<ClinicField, string>> = {};
  if (!draft.name.trim()) errors.name = "nameRequired";
  const email = draft.contactEmail.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    errors.contactEmail = "invalidEmail";
  const phone = draft.phone.trim();
  if (
    phone &&
    (!/^\+?[\d\s().-]+$/.test(phone) ||
      phone.replace(/\D/g, "").length < 7 ||
      phone.replace(/\D/g, "").length > 15)
  )
    errors.phone = "invalidPhone";
  if (!validTimezone(draft.timezone)) errors.timezone = "invalidTimezone";
  if (!LANGUAGES.some(({ code }) => code === draft.defaultLanguage))
    errors.defaultLanguage = "invalidLanguage";
  return errors;
}

export function timezones(current: string) {
  const intl = Intl as typeof Intl & {
    supportedValuesOf?: (key: string) => string[];
  };
  const common = [
    "Africa/Casablanca",
    "Europe/Paris",
    "Europe/London",
    "Asia/Dubai",
    "Asia/Riyadh",
    "America/New_York",
    "UTC",
  ];
  const supported = intl.supportedValuesOf?.("timeZone") ?? common;
  return [
    ...new Set([...common, ...supported, ...(current ? [current] : [])]),
  ].filter(validTimezone);
}

