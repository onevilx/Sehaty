export const LANGUAGES = [
  { code: "en", label: "English", short: "EN" },
  { code: "fr", label: "Français", short: "FR" },
  { code: "ar", label: "العربية", short: "ع" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];

export function getLanguageCode(language?: string): Language {
  const code = language?.toLowerCase().split("-")[0];
  return LANGUAGES.find((option) => option.code === code)?.code ?? "en";
}

/** Use a supported locale for formatted dates as well as translated labels. */
export function getDateLocale(language?: string) {
  return { en: "en-GB", ar: "ar-MA", fr: "fr-FR" }[getLanguageCode(language)];
}
