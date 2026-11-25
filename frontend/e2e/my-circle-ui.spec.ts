import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

// UI contract verification only. These fixtures do not claim the pending
// Friendship APIs or accepted-friend server delivery have been integrated.
test.use({ baseURL: process.env.CIRCLE_UI_URL || "https://localhost" });
const user = {
  id: "5d10a9c6-7e43-4db2-8c6d-92ef1b84ac70",
  full_name: "Soufiane Jammali",
  email: "soufiane.jammali@example.com",
  avatar_url: null,
  locale: "en",
  roles: ["patient"],
  twofa_enabled: false,
  created_at: "2025-05-18T12:00:00Z",
};
const connection = (id: string, full_name: string, online: boolean) => ({
  id: `friendship-${id}`,
  status: "ACCEPTED",
  created_at: "2026-11-06T12:00:00Z",
  online,
  user: { id, full_name, avatar_url: null },
});
const incoming = {
  id: "request-nadia",
  status: "PENDING",
  created_at: "2026-11-24T12:00:00Z",
  user: {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    full_name: "Nadia Rami",
    avatar_url: null,
  },
};

async function setup(page: Page, language = "en") {
  let peers = [
    connection("omar", "Omar El Amrani", true),
    connection("salma", "Salma Bennis", false),
    connection("ilyas", "Ilyas Lahcen", true),
    connection("lina", "Lina Mansouri", false),
  ];
  let outgoing: (typeof incoming)[] = [];
  let received: (typeof incoming)[] = [incoming];
  let socket: WebSocketRoute | undefined;
  let snapshots = 0;
  await page.addInitScript(
    ({ language }) => {
      sessionStorage.setItem(
        "sehaty.access_token",
        "circle-ui-contract-fixture",
      );
      localStorage.setItem("i18nextLng", language);
    },
    { language },
  );
  await page.routeWebSocket("**/socket.io/**", (ws) => {
    socket = ws;
    ws.send(
      '0{"sid":"circle-ui","upgrades":[],"pingInterval":60000,"pingTimeout":20000}',
    );
    ws.onMessage((packet) => {
      if (String(packet).startsWith("40")) ws.send('40{"sid":"circle-user"}');
      else if (packet === "2") ws.send("3");
    });
  });
  await page.route("**/api/**", async (route) => {
    if (!new URL(route.request().url()).pathname.startsWith("/api/"))
      return route.continue();
    const headers = {
      "access-control-allow-origin": new URL(page.url()).origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "authorization,content-type",
      "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    };
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    const url = new URL(route.request().url());
    const method = route.request().method();
    let json: unknown = [];
    if (url.pathname.endsWith("/users/me"))
      json = { ...user, locale: language };
    else if (url.pathname.endsWith("/auth/permissions"))
      json = {
        roles: ["patient"],
        permissions: [
          { action: "read", resource: "notifications" },
          { action: "update", resource: "notifications" },
          { action: "read", resource: "booking" },
          { action: "read", resource: "document" },
        ],
      };
    else if (url.pathname.endsWith("/auth/refresh"))
      json = { access_token: "circle-ui-contract-fixture" };
    else if (url.pathname.endsWith("/users/me/circle") && method === "GET") {
      snapshots++;
      json = { friends: peers, incoming: received, outgoing };
    } else if (url.pathname.endsWith("/users/me/circle") && method === "POST") {
      outgoing = [incoming];
      json = incoming;
    } else if (
      url.pathname.includes("/users/me/circle/") &&
      method === "DELETE"
    ) {
      peers = peers.filter((item) => !url.pathname.endsWith(item.id));
      outgoing = [];
      received = [];
      return route.fulfill({ status: 204, headers });
    } else if (
      url.pathname.includes("/users/me/circle/") &&
      method === "PATCH"
    ) {
      received = [];
      json = incoming;
    } else if (/\/users\/[^/]+\/profile$/.test(url.pathname)) {
      const id = url.pathname.split("/").at(-2);
      json = {
        ...peers.find((item) => item.user.id === id)?.user,
        online: true,
        member_since: "2025-05-18T12:00:00Z",
        connected_since: "2026-11-06T12:00:00Z",
        email: "PRIVATE@example.test",
        note: "PRIVATE CLINICAL NOTE",
      };
    } else if (url.pathname.includes("/clinic"))
      json = {
        id: "clinic-ui",
        name: "Maârif Medical",
        timezone: "Africa/Casablanca",
      };
    await route.fulfill({ json, headers });
  });
  return {
    presence: (user_id: string, online: boolean) =>
      socket?.send(
        `42${JSON.stringify(["circle.presence", { user_id, online }])}`,
      ),
    disconnect: () => socket?.close({ code: 1000 }),
    snapshots: () => snapshots,
  };
}

async function assetsAndOverflow(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const images = await page
    .locator('img[src*="/circle/"]')
    .evaluateAll((items) =>
      items.map((item) => {
        const img = item as HTMLImageElement;
        const rect = img.getBoundingClientRect();
        return {
          src: img.getAttribute("src"),
          loaded: img.complete && img.naturalWidth > 0,
          width: rect.width,
          height: rect.height,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
        };
      }),
    );
  for (const asset of images) {
    expect(asset.loaded).toBe(true);
    expect(asset.width).toBe(asset.naturalWidth);
    expect(asset.height).toBe(asset.naturalHeight);
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("desktop Circle, dialogs, live UI events and existing profile tabs", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.setViewportSize({ width: 1440, height: 960 });
  const harness = await setup(page);
  await page.goto("/profile?section=circle");
  await expect(page.getByText("Omar El Amrani", { exact: true })).toBeVisible();
  await expect(page.getByText("2 online", { exact: true })).toBeVisible();
  await assetsAndOverflow(page);
  await page.screenshot({
    path: "/tmp/sehaty-circle-desktop.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Add connection" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Send request" }).click();
  await expect(dialog.getByRole("alert")).toContainText("valid, complete");
  await dialog.getByLabel("Account ID").fill(incoming.user.id);
  await dialog.getByRole("button", { name: "Send request" }).click();
  await expect(
    dialog.getByRole("heading", { name: "Invitation sent" }),
  ).toBeVisible();
  await assetsAndOverflow(page);
  await dialog.getByRole("button", { name: "Back to my circle" }).click();
  await expect(
    page.getByRole("button", { name: "Add connection" }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "View Omar El Amrani’s profile" })
    .click();
  dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Connection details", { exact: true }),
  ).toBeVisible();
  await expect(dialog).not.toContainText("PRIVATE");
  await assetsAndOverflow(page);
  await page.screenshot({
    path: "/tmp/sehaty-circle-profile.png",
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "View Omar El Amrani’s profile" }),
  ).toBeFocused();
  harness.presence("omar", false);
  await expect(page.getByText("1 online", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "More actions for Omar El Amrani" })
    .click();
  await page.getByRole("menuitem", { name: "Remove connection" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "More actions for Omar El Amrani" }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "More actions for Omar El Amrani" })
    .click();
  await page.getByRole("menuitem", { name: "Remove connection" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove connection", exact: true })
    .click();
  await expect(page.getByText("Omar El Amrani", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("link", { name: "Preferences", exact: true }).click();
  await expect(page.getByLabel("Preferred language")).toBeVisible();
  await page.getByRole("link", { name: "Security", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Security", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Profile", exact: true }).last().click();
  await expect(
    page.getByRole("button", { name: "Edit profile", exact: true }),
  ).toBeVisible();
  await page.goto("/dashboard");
  const preview = page.locator(".circle-dashboard-preview");
  await expect(
    preview.getByRole("heading", { name: "My Circle" }),
  ).toBeVisible();
  await expect(
    preview.getByText("3 connections", { exact: true }),
  ).toBeVisible();
  await assetsAndOverflow(page);
  await preview.getByRole("link", { name: "View my circle" }).click();
  await expect(page).toHaveURL(/\/profile\?section=circle$/);
  expect(errors).toEqual([]);
});

for (const language of ["en", "ar", "fr"])
  test(`mobile ${language} account and connection profile fit the viewport`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setup(page, language);
    await page.goto("/profile?section=circle");
    await expect(
      page.getByText("Omar El Amrani", { exact: true }),
    ).toBeVisible();
    await assetsAndOverflow(page);
    await page.screenshot({
      path: `/tmp/sehaty-circle-mobile-${language}.png`,
      fullPage: true,
    });
    await page.locator(".circle-connection-actions .s-button").first().click();
    await expect(page.locator(".circle-profile-identity")).toBeVisible();
    await assetsAndOverflow(page);
    const bounds = (await page.getByRole("dialog").boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(12);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(378);
    expect(bounds.y).toBeGreaterThanOrEqual(12);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(832);
    await page.screenshot({
      path: `/tmp/sehaty-circle-profile-${language}.png`,
      fullPage: true,
    });
    await expect(page.getByRole("dialog")).toHaveAttribute(
      "dir",
      language === "ar" ? "rtl" : "ltr",
    );
  });
