import React from "react";
import { useTranslation } from "react-i18next";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import globe from "../../assets/landing/globe.svg";
import chevron from "../../assets/landing/chevron.svg";
import { getLanguageCode, LANGUAGES } from "../../i18n/languages";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const current = getLanguageCode(i18n.resolvedLanguage || i18n.language);

  const handleChange = (code: string) => {
    void i18n.changeLanguage(code);
  };

  if (compact)
    return (
      <DropdownMenu.Root dir={i18n.dir()}>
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
            {LANGUAGES.map(({ code, label }) => (
              <DropdownMenu.RadioItem
                key={code}
                value={code}
                className="language-option"
              >
                <span lang={code}>{label}</span>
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
      {LANGUAGES.map((lang) => (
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
          lang={lang.code}
        >
          <input
            type="radio"
            name="lang"
            value={lang.code}
            checked={current === lang.code}
            onChange={() => handleChange(lang.code)}
            style={{ position: "absolute", opacity: 0 }}
          />
          {lang.short}
        </label>
      ))}
    </span>
  );
}

