import { patientText } from "../../i18n/patient";

export function getDocumentLabel(type: string) {
  return type === "ID"
    ? patientText("Identity document")
    : type === "REFERRAL"
      ? patientText("Referral")
      : type;
}
