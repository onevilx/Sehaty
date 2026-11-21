import { useTranslation } from "react-i18next";
import i18n from "../../i18n";
import en from "../../i18n/reception/en.json";
import ar from "../../i18n/reception/ar.json";
import fr from "../../i18n/reception/fr.json";
import { getLanguageCode } from "../../i18n/languages";

import { useReceptionClinic } from "./ReceptionClinicContext";

type TextValues = Record<string, string | number>;
const messageKeys = new Map<string, string>();
for (const dictionary of [en, ar, fr]) {
  for (const [key, value] of Object.entries(dictionary)) {
    if (typeof value === "string") messageKeys.set(value, key);
  }
}

/** Shared reception namespace; changing language never restarts API requests. */
export function receptionText(
  message: string,
  values: TextValues = {},
): string {
  const key = messageKeys.get(message) ?? message;
  return String(
    i18n.t(key, {
      ns: "reception",
      keySeparator: false,
      nsSeparator: false,
      defaultValue: message,
      ...values,
    }),
  );
}

export function receptionLocale() {
  const language = getLanguageCode(i18n.resolvedLanguage || i18n.language);
  return language === "en" ? "en-GB" : `${language}-MA`;
}

export function useReceptionTranslation() {
  useTranslation("reception");
  const clinic = useReceptionClinic();
  return {
    text: receptionText,
    locale: receptionLocale(),
    clinicName: clinic?.name || receptionText("Clinic"),
    timeZone: clinic?.timezone || "Africa/Casablanca",
  };
}

export function receptionStatus(value: string) {
  const documentTypes: Record<string, string> = {
    RESULTS: "Test results",
    INSURANCE: "Insurance document",
    OTHER: "Other document",
  };
  if (documentTypes[value]) return receptionText(documentTypes[value]);
  if (value === "ID") return receptionText("Identity document");
  if (value === "REFERRAL") return receptionText("Medical referral");
  if (value === "CORRECTION_REQUIRED")
    return receptionText("Correction requested");
  const label = value.toLowerCase().replaceAll("_", " ");
  const key = Object.keys(en).find(
    (candidate) => candidate.toLowerCase() === label,
  );
  return key ? receptionText(key) : value;
}

/** Keep backend errors out of translated screens unless a known message exists. */
export function receptionError(message: string | null) {
  if (!message) return "";
  if (messageKeys.has(message)) return receptionText(message);
  return receptionLocale().startsWith("en")
    ? message
    : receptionText("The request could not be completed. Please try again.");
}
