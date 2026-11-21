import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, appendFileSync, readFileSync } from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "../..");
const output = "/tmp/sehaty-language-review";
interface Fixture {
  bookingId: string;
  resourceId: string;
  users: Record<
    string,
    { id: string; email: string; password: string; token: string }
  >;
}
let fixture: Fixture;
const fixtureCommand = (action: string, input?: string) =>
  execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "backend",
      "node",
      "scripts/browser-fixture.cjs",
      action,
    ],
    { cwd: root, encoding: "utf8", input, timeout: 45000 },
  );
async function capture(
  page: Page,
  language: string,
  role: string,
  label: string,
) {
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  await expect(page.locator("html")).toHaveAttribute(
    "dir",
    language === "ar" ? "rtl" : "ltr",
  );
  await page.waitForLoadState("networkidle");
  await expect(page.locator("body")).not.toContainText("interface.");
  const snapshot = await page.evaluate(() => ({
    text: document.body.innerText,
    labels: [
      ...document.querySelectorAll("[aria-label],[placeholder],[title],[alt]"),
    ]
      .filter((n) => n.getBoundingClientRect().width > 0)
      .map((n) => [
        n.tagName,
        n.getAttribute("aria-label"),
        n.getAttribute("placeholder"),
        n.getAttribute("title"),
        n.getAttribute("alt"),
      ]),
    width: innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  const filename = `${language}-${role}-${label.replace(/[^a-z0-9]/gi, "-")}`;
  await page.screenshot({ path: `${output}/${filename}.png`, fullPage: true });
  appendFileSync(
    `${output}/screens.jsonl`,
    JSON.stringify({ language, role, label, url: page.url(), ...snapshot }) +
      "\n",
  );
  expect(
    snapshot.scrollWidth,
    `Overflow: ${role} ${label} ${language}`,
  ).toBeLessThanOrEqual(snapshot.width + 1);
}
test.describe("Full active-route language review", () => {
  test.setTimeout(180000);
  test.beforeAll(() => {
    mkdirSync(output, { recursive: true });
    fixture = JSON.parse(fixtureCommand("create"));
  });
  test.afterAll(() => {
    if (fixture) fixtureCommand("cleanup", JSON.stringify(fixture));
  });
  for (const language of ["en", "fr", "ar"] as const) {
    test(`${language}: landing → login → register → sign-in preserves language`, async ({
      page,
    }) => {
      await page.addInitScript(() => {
        if (!localStorage.getItem("i18nextLng"))
          localStorage.setItem("i18nextLng", "en");
      });
      await page.goto("/");
      await page.locator(".landing-header .language-compact").click();
      await page
        .getByRole("menuitemradio", {
          name: { en: "English", fr: "Français", ar: "العربية" }[language],
          exact: true,
        })
        .click();
      await capture(page, language, "public", "landing");
      await page.locator(".landing-header .landing-nav-signin").click();
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.locator(".auth-login-intro h1")).toHaveText(
        { en: "Welcome back.", fr: "Bon retour.", ar: "أهلاً بعودتك." }[
          language
        ],
      );
      await capture(page, language, "public", "login");
      await page.reload();
      await expect(page.locator(".auth-login-page")).toHaveAttribute(
        "lang",
        language,
      );
      await page.locator(".auth-login-register-link a").click();
      await capture(page, language, "public", "register");
      await page.goto("/login");
      await page.locator("input[type=email]").fill(fixture.users.patient.email);
      await page
        .locator("input[type=password]")
        .fill(fixture.users.patient.password);
      await page.locator("button[type=submit]").click();
      await expect(page).toHaveURL(/\/dashboard$/);
      await capture(page, language, "patient", "after-login");
      await page.reload();
      await capture(page, language, "patient", "after-login-reload");
      for (const route of [
        "/privacy",
        "/terms",
        "/401",
        "/403",
        "/404",
        "/500",
      ]) {
        await page.goto(route);
        await capture(page, language, "public", route);
      }
    });
    for (const role of ["patient", "doctor", "admin", "receptionist"]) {
      test(`${language}: ${role} active screens`, async ({ page }) => {
        await page.addInitScript(
          ({ language, token }) => {
            localStorage.setItem("i18nextLng", language);
            sessionStorage.setItem("sehaty.access_token", token);
          },
          { language, token: fixture.users[role].token },
        );
        const routes: Record<string, string[]> = {
          patient: [
            "/dashboard",
            "/appointments",
            "/documents",
            "/visits",
            "/search",
            `/book?resourceId=${fixture.resourceId}`,
            "/chat",
          ],
          doctor: [
            "/doctor",
            "/doctor/consultations",
            "/doctor/patients",
            `/doctor/patients/${fixture.users.patient.id}`,
            `/doctor/consultations/${fixture.bookingId}`,
          ],
          admin: [
            "/admin",
            "/admin/analytics",
            "/admin/resources",
            "/admin/schedules",
            "/admin/users",
            "/admin/roles",
            "/admin/organizations",
            "/admin/settings",
          ],
          receptionist: [
            "/reception",
            "/reception/reviews",
            "/reception/queue",
            "/reception/messages",
            "/reception/visits",
            `/reception/reviews/${fixture.bookingId}`,
          ],
        };
        for (const route of [
          ...routes[role],
          "/notifications",
          "/profile",
          "/profile?section=preferences",
          "/settings",
        ]) {
          await page.goto(route);
          await capture(page, language, role, route);
          if (role === "admin" && route === "/admin/users") {
            const view = page
              .getByRole("button", {
                name: { en: "View", fr: "Consulter", ar: "عرض" }[language],
                exact: true,
              })
              .first();
            if (await view.isVisible()) {
              await view.click();
              await expect(
                page.locator("section[aria-label] dl").last(),
              ).toBeVisible();
              await capture(page, language, role, "user-details");
            }
          }
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(routes[role][0]);
        await capture(page, language, role, "mobile");
      });
    }
  }
});

// Review non-default states with disposable data. No shared clinic/role writes.
const [en, fr, ar] = ["en", "fr", "ar"].map((language) =>
  JSON.parse(
    readFileSync(
      path.join(root, "frontend/src/i18n/locales", `${language}.json`),
      "utf8",
    ),
  ),
);
function translated(language: string, english: string): string {
  function find(source: unknown, target: unknown): string | undefined {
    if (source === english && typeof target === "string") return target;
    if (
      !source ||
      typeof source !== "object" ||
      !target ||
      typeof target !== "object"
    )
      return;
    for (const key of Object.keys(source)) {
      const result = find(
        (source as Record<string, unknown>)[key],
        (target as Record<string, unknown>)[key],
      );
      if (result !== undefined) return result;
    }
  }
  const result = find(en, { en, fr, ar }[language as "en" | "fr" | "ar"]);
  if (result === undefined) throw new Error(`No catalog label for ${english}`);
  return result;
}
for (const language of ["en", "fr", "ar"]) {
  test(`${language}: auth validation, security, admin and doctor dialogs`, async ({
    page,
    request,
  }) => {
    test.setTimeout(180000);
    const data: Fixture = JSON.parse(fixtureCommand("create"));
    const copy = (english: string) => translated(language, english);
    const button = (english: string) =>
      page.getByRole("button", { name: copy(english), exact: true });
    try {
      await page.addInitScript(
        (lang) => localStorage.setItem("i18nextLng", lang),
        language,
      );
      await page.goto("/register");
      await page.locator("input[type=text]").fill("A");
      await page.locator("input[type=email]").fill("not-an-email");
      await page.locator("input[type=password]").fill("x");
      await page.locator("button[type=submit]").click();
      await expect(page.getByRole("alert")).toBeVisible();
      await capture(page, language, "public", "register-validation");
      await page.goto("/login");
      await page.locator("input[type=email]").fill("not-an-email");
      await page.locator("input[type=password]").fill("example");
      await page.locator("button[type=submit]").click();
      await expect(page.getByRole("alert")).toBeVisible();
      const passwordPadding = await page
        .locator("input[type=password]")
        .evaluate((input) => {
          const style = getComputedStyle(input);
          return Number.parseFloat(
            style.getPropertyValue(
              document.documentElement.dir === "rtl"
                ? "padding-left"
                : "padding-right",
            ),
          );
        });
      expect(passwordPadding).toBeGreaterThanOrEqual(44);
      await capture(page, language, "public", "login-validation");
      await page.route("**/api/auth/login", (route) =>
        route.fulfill({
          json: {
            twofa_required: true,
            challenge_id: "language-review",
            expires_at: new Date(Date.now() + 600000).toISOString(),
          },
        }),
      );
      await page.locator("input[type=email]").fill(data.users.patient.email);
      await page.locator("button[type=submit]").click();
      await expect(page.locator(".auth-login-otp input")).toHaveCount(6);
      await capture(page, language, "public", "login-two-factor");
      await page.unroute("**/api/auth/login");
      await page.evaluate(
        (token) => sessionStorage.setItem("sehaty.access_token", token),
        data.users.admin.token,
      );
      await page.goto("/admin/resources");
      await button("+ Add resource").click();
      let dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await capture(page, language, "admin", "resource-create");
      await dialog
        .getByRole("button", { name: copy("Create resource"), exact: true })
        .click();
      await capture(page, language, "admin", "resource-validation");
      await dialog
        .getByRole("textbox")
        .first()
        .fill("Unsubmitted language review");
      await dialog
        .getByRole("button", { name: copy("Cancel"), exact: true })
        .click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await capture(page, language, "admin", "resource-discard");
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: copy("Discard changes"), exact: true })
        .click();
      await page.goto("/admin/organizations");
      await button("+ Add Staff").click();
      dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await capture(page, language, "admin", "staff-add");
      await dialog.getByRole("textbox").fill(data.users.patient.email);
      await dialog
        .getByRole("button", { name: copy("Find account"), exact: true })
        .click();
      await expect(
        dialog.getByText("Dev5 browser patient", { exact: true }),
      ).toBeVisible();
      await capture(page, language, "admin", "staff-account");
      await dialog
        .getByRole("button", { name: copy("Close"), exact: true })
        .click();
      const discard = page.getByRole("alertdialog");
      if (await discard.isVisible())
        await discard
          .getByRole("button", { name: copy("Discard changes"), exact: true })
          .click();
      await page.goto("/admin/analytics");
      await button("Custom range").click();
      await capture(page, language, "admin", "analytics-dates");
      await page.keyboard.press("Escape");
      await button("View values").click();
      await capture(page, language, "admin", "analytics-values");
      await page.keyboard.press("Escape");
      await page.goto(`/admin/schedules?resourceId=${data.resourceId}`);
      await button("Edit").click();
      await capture(page, language, "admin", "schedule-duration");
      await button("Cancel").click();
      await page.evaluate(
        (token) => sessionStorage.setItem("sehaty.access_token", token),
        data.users.patient.token,
      );
      await page.goto(`/book?bookingId=${data.bookingId}`);
      await capture(page, language, "patient", "submitted-booking");
      await page.goto(`/appointments?bookingId=${data.bookingId}`);
      const patientCopy = JSON.parse(
        readFileSync(
          path.join(root, `frontend/src/i18n/patient/${language}.json`),
          "utf8",
        ),
      );
      await page
        .getByRole("button", {
          name: patientCopy["Cancel appointment"],
          exact: true,
        })
        .click();
      await capture(page, language, "patient", "cancellation-confirmation");
      await page.keyboard.press("Escape");
      const checkedIn = await request.post(
        `/api/reviews/${data.bookingId}/queue`,
        {
          headers: { Authorization: `Bearer ${data.users.receptionist.token}` },
        },
      );
      expect(checkedIn.ok()).toBe(true);
      await page.evaluate(
        (token) => sessionStorage.setItem("sehaty.access_token", token),
        data.users.doctor.token,
      );
      await page.goto("/doctor");
      await page
        .getByTestId(`booking-${data.bookingId}`)
        .getByRole("button")
        .click();
      await capture(page, language, "doctor", "booking-details");
      // Editing a consultation requires the real queue workflow first.
      await page
        .getByRole("dialog")
        .getByRole("button", { name: copy("Call"), exact: true })
        .click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: copy("Start"), exact: true })
        .click();
      await page.keyboard.press("Escape");
      await page.goto(`/doctor/consultations/${data.bookingId}`);
      await page
        .getByRole("button", {
          name: `${copy("Edit")} ${copy("Assessment")}`,
          exact: true,
        })
        .click();
      await capture(page, language, "doctor", "note-editor");
      await page.keyboard.press("Escape");
      await button("Review reason for sharing").click();
      await capture(page, language, "doctor", "reason-sharing");
      await page.keyboard.press("Escape");
      await page.goto("/settings");
      await page.route("**/api/auth/2fa/enable", (route) =>
        route.fulfill({
          json: {
            challenge_id: "review-only",
            expires_at: new Date(Date.now() + 600000).toISOString(),
            message: "Verification code sent",
          },
        }),
      );
      await button("Enable 2FA").click();
      await expect(page.locator("input[inputmode=numeric]")).toBeVisible();
      await capture(page, language, "doctor", "security-code");
      await page.goto(`/doctor/consultations/${data.bookingId}`);
      await page
        .getByRole("button", {
          name: `${copy("Edit")} ${copy("Consultation Summary")}`,
          exact: true,
        })
        .click();
      await page
        .getByRole("dialog")
        .getByRole("textbox")
        .fill("Language review fixture summary");
      await page
        .getByRole("dialog")
        .getByRole("button", { name: copy("Apply Changes"), exact: true })
        .click();
      await button("Review & Complete").click();
      await expect(page.getByRole("dialog")).toContainText(
        "Language review fixture summary",
      );
      await capture(page, language, "doctor", "finalize-review");
      await page
        .getByRole("dialog")
        .getByRole("button", { name: copy("Finalize & Complete"), exact: true })
        .click();
      await expect(
        page.getByRole("dialog", {
          name: copy("Consultation Completed"),
          exact: true,
        }),
      ).toBeVisible();
      await capture(page, language, "doctor", "completed");
      await page.evaluate(
        (token) => sessionStorage.setItem("sehaty.access_token", token),
        data.users.patient.token,
      );
      await page.goto("/visits");
      await expect(page.locator(".visit-summaries-list")).toContainText(
        data.bookingId.slice(0, 8).toUpperCase(),
      );
      await capture(page, language, "patient", "completed-visits");
      await page.goto(`/visits/${data.bookingId}`);
      await expect(page.getByTestId("visit-summary")).toContainText(
        "Language review fixture summary",
      );
      await capture(page, language, "patient", "visit-summary");
      await page.setViewportSize({ width: 390, height: 844 });
      await capture(page, language, "patient", "visit-summary-mobile");
      await page.goto("/notifications");
      await expect(page.locator(".notification-unread")).not.toHaveCount(0);
      await capture(page, language, "patient", "notifications-unread");
      await button("Mark all as read").click();
      await expect(page.locator(".notification-unread")).toHaveCount(0);
      await capture(page, language, "patient", "notifications-read");
    } finally {
      fixtureCommand("cleanup", JSON.stringify(data));
    }
  });
}
