export function getDocumentLabel(type: string) {
  return type === "ID"
    ? "Identity document"
    : type === "REFERRAL"
      ? "Referral"
      : type;
}
