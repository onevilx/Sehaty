import { afterEach, describe, expect, it } from "vitest";
import i18n from "./index";
import en from "./locales/en.json";
import ar from "./locales/ar.json";
import fr from "./locales/fr.json";
import patientEn from "./patient/en.json";
import patientAr from "./patient/ar.json";
import patientFr from "./patient/fr.json";
import receptionEn from "./reception/en.json";
import receptionAr from "./reception/ar.json";
import receptionFr from "./reception/fr.json";
function keys(object: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(object).flatMap(([key, value]) =>
    typeof value === "object" && value !== null
      ? keys(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}
afterEach(async () => {
  await i18n.changeLanguage("en");
});
describe("Interface language coverage and direction", () => {
  it("provides every Arabic plural category instead of falling back to English for counts such as two", async () => {
    function check(dictionary: Record<string, unknown>, prefix = "") {
      for (const [key, value] of Object.entries(dictionary)) {
        if (value && typeof value === "object")
          check(value as Record<string, unknown>, `${prefix}${key}.`);
        if (key.endsWith("_other")) {
          for (const category of [
            "zero",
            "one",
            "two",
            "few",
            "many",
            "other",
          ]) {
            expect(
              dictionary[`${key.slice(0, -6)}_${category}`],
              `${prefix}${key} missing ${category}`,
            ).toBeTypeOf("string");
          }
        }
      }
    }
    check(ar);
    check(patientAr);
    check(receptionAr);
    await i18n.changeLanguage("ar");
    expect(i18n.t("doctor.slotCount", { count: 2 })).toBe("فترتان");
    expect(i18n.t("doctor.sessionCount", { count: 2 })).toBe("جلستان");
    expect(
      i18n.t("adminOverview.bookingCount", { count: 2, formattedCount: "٢" }),
    ).toBe("حجزان");
  });
  it.each([
    ["patient", patientEn, patientAr],
    ["reception", receptionEn, receptionAr],
  ])(
    "has Arabic translations for every English key in the %s catalog",
    (_, english, arabic) => {
      const translated = new Set(keys(arabic));
      for (const key of keys(english))
        expect(translated.has(key), `Missing Arabic translation: ${key}`).toBe(
          true,
        );
    },
  );
  it.each(["en", "ar", "fr"])(
    "translates new Dev5 action notifications and exports in %s",
    async (language) => {
      await i18n.changeLanguage(language);
      expect(i18n.t("adminOverview.exportCsv")).not.toBe(
        "adminOverview.exportCsv",
      );
      expect(
        i18n.t("notifications.actions.deleted", {
          entity: i18n.t("notifications.entities.document"),
        }),
      ).not.toContain("{{");
      expect(i18n.t("notifications.openMessage")).not.toBe(
        "notifications.openMessage",
      );
    },
  );
  it("keeps EN/AR message keys aligned while allowing Arabic plural forms", () => {
    const englishKeys = new Set(keys(en));
    const arabicKeys = new Set(keys(ar));
    for (const key of englishKeys) {
      expect(arabicKeys.has(key), `Missing Arabic translation: ${key}`).toBe(
        true,
      );
    }
    for (const key of arabicKeys) {
      if (englishKeys.has(key)) continue;
      const plural = key.match(/^(.*)_(zero|two|few|many)$/);
      expect(plural, `Unexpected Arabic translation: ${key}`).not.toBeNull();
      expect(englishKeys.has(`${plural![1]}_other`)).toBe(true);
    }
  });
  it("applies Arabic direction and actual translated status labels", async () => {
    await i18n.changeLanguage("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ar");
    expect(i18n.t("doctor.board")).toBe(ar.doctor.board);
    expect(i18n.t("status.IN_PROGRESS")).toBe(ar.status.IN_PROGRESS);
  });
  it("restores left-to-right direction for English", async () => {
    await i18n.changeLanguage("ar");
    await i18n.changeLanguage("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(i18n.t("notifications.title")).toBe(en.notifications.title);
  });
  it.each([
    ["shared", en, fr],
    ["patient", patientEn, patientFr],
    ["reception", receptionEn, receptionFr],
  ])(
    "keeps French and English keys aligned in the %s catalog",
    (_, english, french) => {
      expect(keys(french).sort()).toEqual(keys(english).sort());
    },
  );
  it("applies French translations and left-to-right direction for fr-MA", async () => {
    await i18n.changeLanguage("ar");
    await i18n.changeLanguage("fr-MA");
    expect(i18n.resolvedLanguage).toBe("fr");
    expect(document.documentElement.lang).toBe("fr");
    expect(document.documentElement.dir).toBe("ltr");
    expect(i18n.t("clinicSettings.french")).toBe("Français");
    expect(i18n.t("Apply filters", { ns: "patient" })).toBe(
      "Appliquer les filtres",
    );
    expect(i18n.t("layout.nav.queue", { ns: "reception" })).toBe(
      "File d’attente en direct",
    );
  });
  it("restores French account text alongside other translated modules", async () => {
    expect(keys(fr.account).sort()).toEqual(keys(en.account).sort());
    await i18n.changeLanguage("ar");
    await i18n.changeLanguage("fr");
    expect(i18n.resolvedLanguage).toBe("fr");
    expect(document.documentElement.lang).toBe("fr");
    expect(document.documentElement.dir).toBe("ltr");
    expect(i18n.t("account.profile.title")).toBe(fr.account.profile.title);
    expect(i18n.t("notifications.title")).toBe(fr.notifications.title);
  });
  it("falls back to English for an unsupported locale", async () => {
    await i18n.changeLanguage("ar");
    await i18n.changeLanguage("es");
    expect(i18n.resolvedLanguage).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(i18n.t("notifications.title")).toBe(en.notifications.title);
  });
});
