import React from "react";
import { useTranslation } from "react-i18next";

const LANGS = [
  { code: "en", label: "EN" },
  { code: "fr", label: "FR" },
  { code: "ar", label: "ع" },
];

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const current = i18n.language;

  const handleChange = (code: string) => {
    i18n.changeLanguage(code);
    document.documentElement.dir = code === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = code;
  };

  return (
    <span
      className="language-switcher"
      style={{
        display: "inline-flex",
        border: "1px solid var(--color-divider)",
        fontSize: "11px",
      }}
    >
      {LANGS.map((lang) => (
        <label
          key={lang.code}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "3px 8px",
            cursor: "pointer",
            position: "relative",
            background:
              current === lang.code ? "var(--color-accent)" : "transparent",
            color: current === lang.code ? "var(--color-bg)" : undefined,
            borderInlineStart:
              lang.code !== "en" ? "1px solid var(--color-divider)" : undefined,
          }}
          {...(lang.code === "ar" ? { lang: "ar" } : {})}
        >
          <input
            type="radio"
            name="lang"
            value={lang.code}
            checked={current === lang.code}
            onChange={() => handleChange(lang.code)}
            style={{ position: "absolute", opacity: 0 }}
          />
          {lang.label}
        </label>
      ))}
    </span>
  );
}
