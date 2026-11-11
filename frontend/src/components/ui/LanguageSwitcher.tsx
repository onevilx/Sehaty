import React from "react";
import { useTranslation } from "react-i18next";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import globe from "../../assets/landing/globe.svg";
import chevron from "../../assets/landing/chevron.svg";

const LANGS = [
  { code: "en", label: "EN" },
  { code: "fr", label: "FR" },
  { code: "ar", label: "ع" },
];

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const current = (i18n.resolvedLanguage || i18n.language).split("-")[0];

  const handleChange = (code: string) => {
    i18n.changeLanguage(code);
    document.documentElement.dir = code === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = code;
  };

  if (compact)
    return (
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className="language-compact"
            aria-label={t("landing.language")}
          >
            <img src={globe} alt="" width={20} height={20} />
            <span>{current.toUpperCase()}</span>
            <img src={chevron} alt="" width={16} height={16} />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          className="language-options"
          align="end"
          sideOffset={6}
        >
          <DropdownMenu.RadioGroup value={current} onValueChange={handleChange}>
            {LANGS.map(({ code }) => (
              <DropdownMenu.RadioItem
                key={code}
                value={code}
                className="language-option"
              >
                <span lang={code}>
                  {code === "ar"
                    ? "العربية"
                    : code === "fr"
                      ? "Français"
                      : "English"}
                </span>
                <DropdownMenu.ItemIndicator aria-hidden="true">
                  ✓
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    );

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
