import { cleanup, render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, expect, it } from "vitest";
import en from "../../i18n/locales/en.json";
import ar from "../../i18n/locales/ar.json";
import { VisitDetails } from "./VisitDetails";

afterEach(cleanup);
it("shows the clinic-local scheduled day across midnight", async () => {
  const i18n = createInstance();
  await i18n
    .use(initReactI18next)
    .init({ lng: "en", resources: { en: { translation: en } } });
  render(
    <I18nextProvider i18n={i18n}>
      <VisitDetails
        scheduledAt="2026-11-09T23:30:00Z"
        scheduledLocal="2026-11-10T08:30:00"
        clinic={{ id: "clinic", name: "Actual Clinic", timezone: "Asia/Tokyo" }}
      />
    </I18nextProvider>,
  );
  expect(screen.getByText("Actual Clinic")).toBeVisible();
  expect(screen.getByText(/Nov 10, 2026/)).toHaveTextContent("8:30 AM");
});
it("translates metadata and leaves an unknown visit date empty", async () => {
  const i18n = createInstance();
  await i18n
    .use(initReactI18next)
    .init({ lng: "ar", resources: { ar: { translation: ar } } });
  render(
    <I18nextProvider i18n={i18n}>
      <VisitDetails
        scheduledAt={null}
        scheduledLocal={null}
        clinic={{ id: "clinic", name: "عيادة", timezone: "Africa/Casablanca" }}
      />
    </I18nextProvider>,
  );
  expect(screen.getByText(ar.doctor.date)).toBeVisible();
  expect(screen.getByText("—")).toBeVisible();
});
