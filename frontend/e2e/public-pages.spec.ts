import { test, expect } from "@playwright/test";

const headings = {
  en: {
    "401": "Sign in to continue.",
    "403": "This page is restricted.",
    "404": "This page isn’t here.",
    "500": "Something went wrong.",
    privacy: "Privacy Policy",
    terms: "Terms of Service",
  },
  ar: {
    "401": "سجّل الدخول للمتابعة.",
    "403": "هذه الصفحة غير متاحة لحسابك.",
    "404": "لم نعثر على هذه الصفحة.",
    "500": "حدث خطأ غير متوقع.",
    privacy: "سياسة الخصوصية",
    terms: "شروط الخدمة",
  },
};
for (const language of ["en", "ar"] as const) {
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
  ]) {
    for (const route of [
      "401",
      "403",
      "404",
      "500",
      "privacy",
      "terms",
    ] as const) {
      test(`${route} matches ${language} responsive structure at ${viewport.width}`, async ({
        page,
      }) => {
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.setViewportSize(viewport);
        await page.addInitScript(
          (language) => localStorage.setItem("i18nextLng", language),
          language,
        );
        await page.goto(`/${route}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          headings[language][route],
        );
        await expect(page.locator("html")).toHaveAttribute(
          "dir",
          language === "ar" ? "rtl" : "ltr",
        );
        await page.evaluate(() => document.fonts.ready);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        const images = await page.locator("img").evaluateAll((images) =>
          images
            .filter(
              (img) =>
                img.getBoundingClientRect().width &&
                img.getBoundingClientRect().height,
            )
            .map((img) => ({
              loaded: img.complete && img.naturalWidth > 0,
              src: img.getAttribute("src"),
            })),
        );
        expect(
          images.every(
            (img) => img.loaded && !img.src?.includes("figma.com/api"),
          ),
        ).toBe(true);
        if (route === "privacy" || route === "terms") {
          await expect(page.locator(".legal-article section")).toHaveCount(9);
          await expect(page.locator(".legal-notice")).toBeVisible();
          await expect(page.locator(".legal-related button")).toBeDisabled();
          await expect(page.locator(".landing-footer-bottom")).toBeAttached();
          const box = await page.locator(".legal-article").boundingBox();
          expect(Math.round(box!.width)).toBe(
            viewport.width === 1440 ? 816 : 346,
          );
        } else {
          const card = await page.locator(".system-error-card").boundingBox();
          expect(Math.round(card!.width)).toBe(
            viewport.width === 1440 ? 560 : 366,
          );
          expect(card!.x).toBeGreaterThanOrEqual(0);
          expect(card!.x + card!.width).toBeLessThanOrEqual(viewport.width);
          expect(card!.y + card!.height).toBeLessThan(viewport.height - 108);
          if (viewport.width === 1440) {
            const room = await page
              .locator('[data-artwork="room-patient"] img')
              .boundingBox();
            const plants = await page
              .locator('[data-artwork="plants"] img')
              .boundingBox();
            expect(Math.round(room!.width)).toBe(1440);
            expect(Math.round(room!.height)).toBe(1000);
            expect(Math.round(plants!.width)).toBe(170);
            expect(Math.round(plants!.height)).toBe(247);
          } else await expect(page.locator(".system-error-scene")).toBeHidden();
        }
        if (route === "401" || route === "404" || route === "privacy")
          await page.screenshot({
            path: `/tmp/sehaty-public-${route}-${language}-${viewport.width}.png`,
          });
        expect(errors).toEqual([]);
      });
    }
  }
}

test("public language selection persists between legal and error pages and on reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("i18nextLng"))
      localStorage.setItem("i18nextLng", "en");
  });
  await page.goto("/privacy");
  await page.locator(".landing-header .language-compact").click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(3);
  await expect(
    page.getByRole("menuitemradio", { name: "Français" }),
  ).toBeVisible();
  await page.getByRole("menuitemradio", { name: "العربية" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    headings.ar.privacy,
  );
  await page.locator('.legal-related a[href="/terms"]').click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    headings.ar.terms,
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.goto("/missing-public-page");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    headings.ar[404],
  );
  await page.locator(".language-compact").click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    headings.en[404],
  );
});

test("401 offers sign-in while anonymous protected visits retain the existing login redirect", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("i18nextLng", "en"));
  await page.goto("/401");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator(".system-error-card")).toHaveCount(0);
});

test("unknown routes recover through history and direct visits fall back to home", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("i18nextLng", "en"));
  await page.goto("/privacy");
  await page.locator('.legal-related a[href="/terms"]').click();
  // Exercise client-side history without reloading the document.
  await page.evaluate(() => {
    history.pushState({ idx: history.state.idx + 1 }, "", "/unknown-path");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.locator(".system-error-code")).toHaveText("404");
  await page.getByRole("button", { name: "Go back", exact: true }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await page.goto("/another-unknown-path");
  await page.getByRole("button", { name: "Go back", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("500 retry reloads the current URL and mobile legal navigation works", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("i18nextLng", "en"));
  await page.goto("/500");
  const loaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Try again" }).click();
  await loaded;
  await expect(page).toHaveURL(/\/500$/);
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/terms");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.locator(".landing-menu-trigger").click();
  await page.getByRole("menuitem", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});
