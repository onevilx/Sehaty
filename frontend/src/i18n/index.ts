import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import en from "./locales/en.json";
import ar from "./locales/ar.json";
import patientEn from "./patient/en.json";
import patientAr from "./patient/ar.json";
import receptionEn from "./reception/en.json";
import receptionAr from "./reception/ar.json";

function syncDirection(language: string) {
  const locale =
    (i18n.resolvedLanguage || language).split("-")[0] === "ar" ? "ar" : "en";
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
    },
    supportedLngs: ["en", "ar"],
    nonExplicitSupportedLngs: true,
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  })
  .then(() => syncDirection(i18n.resolvedLanguage || i18n.language || "en"));
export default i18n;
