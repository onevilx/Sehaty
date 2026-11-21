import { useTranslation } from "react-i18next";
import i18n from "./index";
import en from "./patient/en.json";
import ar from "./patient/ar.json";
import fr from "./patient/fr.json";

type TextValues = Record<string, string | number>;
const messageKeys = new Map(
  [en, ar, fr].flatMap((dictionary) =>
    Object.entries(dictionary).map(([key, value]) => [value, key] as const),
  ),
);

// The patient namespace uses readable English phrases as translation keys.
// Disabling key separators keeps punctuation in those phrases literal.
export function patientText(message: string, values: TextValues = {}): string {
  return String(
    i18n.t(message, {
      ns: "patient",
      keySeparator: false,
      nsSeparator: false,
      defaultValue: message,
      ...values,
    }),
  );
}

export function patientLocale() {
  return i18n.resolvedLanguage || i18n.language || "en";
}

/** Subscribe UI components without adding language to request/hold dependencies. */
export function usePatientTranslation() {
  useTranslation("patient");
  return { text: patientText, locale: patientLocale() };
}

/** Translate known messages; use a localized fallback for unknown non-English errors. */
export function patientMessage(message: string): string {
  const key = messageKeys.get(message);
  if (key) return patientText(key);
  if (
    i18n.exists(message, {
      ns: "patient",
      keySeparator: false,
      nsSeparator: false,
    })
  ) {
    return patientText(message);
  }
  return patientLocale().startsWith("en")
    ? message
    : patientText("The request could not be completed. Please try again.");
}

export function patientStatus(status: string): string {
  return i18n.exists(status, { ns: "patient", keySeparator: false })
    ? patientText(status)
    : patientText("Status unavailable");
}
