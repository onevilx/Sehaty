import { patientText } from "../../i18n/patient";

export function getDocumentLabel(type: string) {
  const labels: Record<string, string> = {
    RESULTS: "Test results",
    INSURANCE: "Insurance document",
    OTHER: "Other document",
  };
  if (labels[type]) return patientText(labels[type]);
  return type === "ID"
    ? patientText("Identity document")
    : type === "REFERRAL"
      ? patientText("Referral")
      : type;
}

