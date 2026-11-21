import { afterEach, describe, expect, it } from "vitest";
import i18n from "./index";
import en from "./locales/en.json";
import ar from "./locales/ar.json";
import fr from "./locales/fr.json";
import receptionEn from "./reception/en.json";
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
describe("Dev5 language coverage and direction", () => {
  it("keeps every Reception key translated in French", () => {
    const frenchKeys = new Set(keys(receptionFr));
    for (const key of keys(receptionEn)) {
      expect(
        frenchKeys.has(key),
        `Missing French Reception translation: ${key}`,
      ).toBe(true);
    }
  });
  it("keeps EN/AR message keys aligned while allowing Arabic plural forms", () => {
    const englishKeys = new Set(keys(en));
    const arabicKeys = new Set(keys(ar));
    for (const key of englishKeys) {
      expect(arabicKeys.has(key), `Missing Arabic translation: ${key}`).toBe(true);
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
  it("applies French with left-to-right direction", async () => {
    await i18n.changeLanguage("ar");
    await i18n.changeLanguage("fr");
    expect(i18n.resolvedLanguage).toBe("fr");
    expect(document.documentElement.lang).toBe("fr");
    expect(document.documentElement.dir).toBe("ltr");
    expect(i18n.t("notifications.title")).toBe(fr.notifications.title);
  });
  it("falls back to English for an unsupported locale", async () => {
    await i18n.changeLanguage("de");
    expect(i18n.resolvedLanguage).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
  });
});
