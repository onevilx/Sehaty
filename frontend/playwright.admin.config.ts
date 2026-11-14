import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testMatch: [
    "admin-schedule-slots.spec.ts",
    "admin-catalog.spec.ts",
    "admin-users.spec.ts",
    "admin-staff.spec.ts",
    "admin-clinic-settings.spec.ts",
  ],
  timeout: 60000,
  use: {
    ...base.use,
    channel: undefined,
    baseURL: process.env.ADMIN_E2E_BASE_URL ?? "https://localhost",
  },
});
