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
import circleEn from "./circle/en.json";
import circleFr from "./circle/fr.json";
import circleAr from "./circle/ar.json";
import { getLanguageCode, LANGUAGES } from "./languages";

function syncDirection(language: string) {
  const locale = getLanguageCode(i18n.resolvedLanguage || language);
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  document.documentElement.lang = locale;
}
i18n.on("languageChanged", syncDirection);
void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        translation: en,
        patient: patientEn,
        reception: receptionEn,
        circle: circleEn,
      },
      ar: {
        translation: ar,
        patient: patientAr,
        reception: receptionAr,
        circle: circleAr,
      },
      fr: {
        translation: fr,
        patient: patientFr,
        reception: receptionFr,
        circle: circleFr,
      },
    },
    supportedLngs: LANGUAGES.map(({ code }) => code),
    nonExplicitSupportedLngs: true,
    fallbackLng: "en",
    // One persisted UI choice across landing, auth, redirects and reloads.
    // Do not infer a different language from the current route or stale cookies.
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "i18nextLng",
      caches: ["localStorage"],
    },
    interpolation: { escapeValue: false },
  })
  .then(() => syncDirection(i18n.resolvedLanguage || i18n.language || "en"));
export default i18n;
