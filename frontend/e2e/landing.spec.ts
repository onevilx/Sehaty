import { expect, test } from "@playwright/test";

test("public home supports account navigation, keyboard access and mobile RTL", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("i18nextLng", "en"));
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your visit, with less waiting.",
  );
  await expect(page.locator(".landing-nav img")).toHaveJSProperty(
    "naturalWidth",
    159,
  );
  await expect(page.locator(".landing-theme")).not.toContainText(
    "Live from the clinic",
  );
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.getByRole("link", { name: "Create an account" }).first().click();
  await expect(page).toHaveURL(/\/register$/);
  await page.goto("/");
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [language, title] of [
      ["en", "Your visit, with less waiting."],
      ["fr", "Votre visite, avec moins d’attente."],
      ["ar", "زيارتك، بانتظار أقل."],
    ]) {
      await page.goto("/");
      await page.locator(`input[name="lang"][value="${language}"]`).check();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(page.locator("html")).toHaveAttribute(
        "dir",
        language === "ar" ? "rtl" : "ltr",
      );
      const bounds = await page.evaluate(() => ({
        width: innerWidth,
        content: document.documentElement.scrollWidth,
      }));
      expect(bounds.content).toBeLessThanOrEqual(bounds.width);
      await expect(page.locator(".landing-nav img")).toHaveJSProperty(
        "naturalWidth",
        language === "ar" ? 131 : 159,
      );
    }
  }
});
