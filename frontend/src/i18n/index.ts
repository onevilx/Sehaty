import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import en from "./locales/en.json";
import ar from "./locales/ar.json";
import fr from "./locales/fr.json";
import patientEn from "./patient/en.json";
import patientAr from "./patient/ar.json";
import patientFr from "./patient/fr.json";
import receptionEn from "./reception/en.json";
import receptionAr from "./reception/ar.json";
import receptionFr from "./reception/fr.json";

function syncDirection(language: string) {
  const requestedLocale = (i18n.resolvedLanguage || language).split("-")[0];
  const locale = requestedLocale === "ar" ? "ar" : requestedLocale === "fr" ? "fr" : "en";
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  document.documentElement.lang = locale;
}
i18n.on("languageChanged", syncDirection);
void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en, patient: patientEn, reception: receptionEn },
      ar: { translation: ar, patient: patientAr, reception: receptionAr },
      fr: { translation: fr, patient: patientFr, reception: receptionFr },
    },
    supportedLngs: ["en", "ar", "fr"],
    nonExplicitSupportedLngs: true,
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  })
  .then(() => syncDirection(i18n.resolvedLanguage || i18n.language || "en"));
export default i18n;
