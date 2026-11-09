import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import en from './locales/en.json';
import fr from './locales/fr.json';
import ar from './locales/ar.json';

function syncDirection(language: string) {
  document.documentElement.dir = i18n.dir(language);
  document.documentElement.lang = language.split('-')[0];
}
i18n.on('languageChanged', syncDirection);
void i18n.use(LanguageDetector).use(initReactI18next).init({
  resources: { en: { translation: en }, fr: { translation: fr }, ar: { translation: ar } },
  supportedLngs: ['en', 'fr', 'ar'], nonExplicitSupportedLngs: true,
  fallbackLng: 'en', interpolation: { escapeValue: false },
}).then(() => syncDirection(i18n.resolvedLanguage || i18n.language || 'en'));
export default i18n;
