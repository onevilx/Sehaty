import { expect, test, type Page } from "@playwright/test";

test.use({
  baseURL: process.env.PLAYWRIGHT_BASE_URL || "https://localhost",
  reducedMotion: "no-preference",
});
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("i18nextLng")) localStorage.setItem("i18nextLng", "en");
  });
});
async function jump(page: Page, progress: number) {
  await page.evaluate((progress) => {
    document.documentElement.style.scrollBehavior = "auto";
    const track = document.querySelector(".landing-story-track")!;
    window.scrollTo(
      0,
      track.getBoundingClientRect().top +
        scrollY +
        ((track.clientHeight - innerHeight) * progress) / 0.79,
    );
  }, progress);
}

test("Figma landing exposes keyboard navigation and the existing sign-in route", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "One visit.The right people,connected.",
  );
  await expect(page.locator(".landing-header .landing-brand")).toHaveJSProperty(
    "naturalWidth",
    159,
  );
  await expect(page.locator(".landing-header .landing-brand")).toHaveJSProperty(
    "naturalHeight",
    54,
  );
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page
    .getByRole("link", { name: "Sign in to Sehaty", exact: true })
    .click();
  await expect(page).toHaveURL(/\/login$/);
});

test("original mobile artwork and Arabic composition stay inside the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Choose language" }).click();
  await page.getByRole("menuitemradio", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "زيارة واحدة،وكل من يهتم بكعلى تواصل.",
  );
  const figure = page.locator(
    '.landing-seated-patient [data-artwork="patient-browse"] img',
  );
  await expect(figure).toHaveJSProperty("naturalWidth", 400);
  const figureBounds = (await figure.boundingBox())!;
  expect(Math.round(figureBounds.width)).toBe(252);
  expect(Math.round(figureBounds.x)).toBe(32);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.getByRole("button", { name: "افتح قائمة التنقل" }).click();
    await page.getByRole("menuitem", { name: "لمن صُمّمت" }).click();
    await expect(page.locator("#roles")).toBeInViewport();
    await expect(page.locator(".landing-footer-links button")).toBeDisabled();
    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = "auto";
      scrollTo(0, 0);
    });
  }
  const broken = await page
    .locator("img")
    .evaluateAll(
      (images) =>
        images.filter((image) => !(image as HTMLImageElement).naturalWidth)
          .length,
    );
  expect(broken).toBe(0);
});

test("scrolling tells a reversible illustrated visit story without submitting real data", async ({
  page,
}) => {
  const mutations: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() !== "GET" &&
      /\/(booking|queue|reviews)(\/|\?|$)/.test(new URL(request.url()).pathname)
    )
      mutations.push(request.url());
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await jump(page, 0.24);
  await expect(page.locator(".landing-story-viewport")).toHaveAttribute(
    "data-scene",
    "PlayCPress",
  );
  await expect(page.locator(".landing-demo-send")).toHaveText("Send request");
  await jump(page, 0.27);
  await expect(page.locator(".landing-visit-status")).toHaveText(
    "Awaiting review",
  );
  await jump(page, 0.44);
  await expect(page.locator(".landing-visit-status")).toHaveText("Approved");
  await jump(page, 0.71);
  await expect(page.locator(".landing-visit-status")).toHaveText(
    "In consultation",
  );
  await jump(page, 0.79);
  await expect(page.locator(".landing-visit-status")).toHaveText("Completed");
  await jump(page, 0.27);
  await expect(page.locator(".landing-visit-status")).toHaveText(
    "Awaiting review",
  );
  expect(mutations).toEqual([]);
});

test("reduced motion supports only English and Arabic", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".landing-pinned-scene")).toHaveCount(0);
  await expect(page.locator(".landing-reduced-story > section")).toHaveCount(8);
  await page.getByRole("button", { name: "Choose language" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(2);
  await page.getByRole("menuitemradio", { name: "العربية" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "زيارة واحدة،وكل من يهتم بكعلى تواصل.",
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("Arabic mobile intermediate frames use the retrieved source geometry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Choose language" }).click();
  await page.getByRole("menuitemradio", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  for (const [progress, scene] of [
    [0.34, "PlayDChat"],
    [0.4, "PlayDPress"],
    [0.59, "F"],
    [0.62, "GCalled"],
    [0.79, "H"],
  ] as const) {
    await jump(page, progress + 0.00005);
    await expect(page.locator(".landing-story-viewport")).toHaveAttribute(
      "data-scene",
      scene,
    );
    await page.screenshot({ path: `/tmp/sehaty-landing-ar-${scene}.png` });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("retired cached language falls back to English and auth shares EN/AR switching", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("locale-fixture-seeded")) {
      localStorage.setItem("i18nextLng", "fr");
      localStorage.setItem("sehaty-lang", "fr");
      sessionStorage.setItem("locale-fixture-seeded", "1");
    }
    Object.defineProperty(navigator, "language", { value: "fr-FR" });
    Object.defineProperty(navigator, "languages", { value: ["fr-FR"] });
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("button", { name: "Choose language" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(2);
  await page.getByRole("menuitemradio", { name: "العربية" }).click();
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "أهلاً بعودتك.", exact: true }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "اختر اللغة", exact: true }).click();
  await expect(page.getByRole("option")).toHaveCount(2);
  await page.getByRole("option", { name: "English", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Create an account", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your care starts here.", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Select language", exact: true }).click();
  await expect(page.getByRole("option")).toHaveCount(2);
  await page.getByRole("option", { name: "العربية", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "تبدأ رعايتك من هنا.", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});
