// Called by verify-circle.cjs with CIRCLE_BROWSER=1, against its disposable DB.
// Uses the actual React app, HTTP APIs and Socket.IO; no route/socket fixtures.
const { randomUUID } = require('node:crypto');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, expect } = require('../../frontend/node_modules/@playwright/test');

module.exports = async function verifyCircleBrowser({ app, prisma, jwt, url }) {
  const frontend = resolve(__dirname, '../../frontend');
  const { createServer } = await import(pathToFileURL(
    resolve(frontend, 'node_modules/vite/dist/node/index.js'),
  ).href);
  // Loopback-only HTTP for this disposable harness; the normal app keeps HTTPS.
  process.env.VITE_API_URL = url;
  process.env.VITE_WS_URL = url;
  const vite = await createServer({
    root: frontend,
    configFile: resolve(frontend, 'vite.config.ts'),
    server: { host: '127.0.0.1', port: 0, https: false, open: false },
    logLevel: 'error',
  });
  let browser;
  const users = [];
  try {
    await vite.listen();
    const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
    const role = await prisma.role.upsert({
      where: { name: 'patient' }, create: { name: 'patient' }, update: {},
    });
    async function patient(name) {
      const user = await prisma.user.create({
        data: {
          email: randomUUID() + '@circle-browser.test', fullName: name,
          locale: 'en', userRoles: { create: { roleId: role.id } },
        },
      });
      users.push(user.id);
      return { ...user, token: jwt.sign({ sub: user.id, email: user.email, roles: ['patient'] }) };
    }
    const [a, b, c] = await Promise.all([
      patient('Presence Patient A'), patient('Presence Patient B'), patient('Unrelated Patient'),
    ]);
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    async function session(user) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1050 } });
      await context.addInitScript((token) => {
        sessionStorage.setItem('sehaty.access_token', token);
        localStorage.setItem('i18nextLng', 'en');
      }, user.token);
      return context;
    }
    const [aContext, bContext, cContext] = await Promise.all([a, b, c].map(session));
    async function page(context, events = []) {
      const current = await context.newPage();
      current.on('websocket', (socket) => {
        socket.on('framereceived', ({ payload }) => {
          const packet = String(payload);
          if (!packet.startsWith('42')) return;
          const [name, data] = JSON.parse(packet.slice(2));
          if (name === 'circle.presence') events.push(data);
        });
      });
      await current.goto(origin + '/profile?section=circle');
      await expect(current.getByText('Your circle starts here', { exact: true })).toBeVisible();
      return current;
    }
    const bEvents = [], cEvents = [];
    let aPage = await page(aContext);
    const bPage = await page(bContext, bEvents);
    await page(cContext, cEvents);

    await aPage.getByRole('button', { name: 'Add connection' }).first().click();
    let dialog = aPage.getByRole('dialog');
    await dialog.getByLabel('Account ID').fill(b.id);
    await dialog.getByRole('button', { name: 'Send request' }).click();
    await expect(dialog.getByRole('heading', { name: 'Invitation sent' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Back to my circle' }).click();
    await expect(bPage.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
    await bPage.getByRole('button', { name: 'Accept', exact: true }).click();
    const aRow = () => bPage.locator('.circle-connection').filter({ hasText: a.fullName });
    const bRow = () => aPage.locator('.circle-connection').filter({ hasText: b.fullName });
    await expect(aRow().getByText('Online', { exact: true })).toBeVisible();
    await expect(bRow().getByText('Online', { exact: true })).toBeVisible();
    await bPage.screenshot({ path: '/tmp/sehaty-circle-live-online.png', fullPage: true });

    const second = await aContext.newPage();
    await second.goto(origin + '/profile?section=circle');
    await expect(second.locator('.circle-connection').getByText('Online', { exact: true })).toBeVisible();
    await aPage.close();
    const { AppGateway } = require('../dist/src/gateway/app.gateway');
    const gateway = app.get(AppGateway);
    await expect.poll(async () => (await gateway.server.in(`user:${a.id}`).fetchSockets()).length).toBe(1);
    await expect(aRow().getByText('Online', { exact: true })).toBeVisible();
    await second.close();
    await expect(aRow().getByText('Offline', { exact: true })).toBeVisible();
    await bPage.screenshot({ path: '/tmp/sehaty-circle-live-offline.png', fullPage: true });

    aPage = await aContext.newPage();
    await aPage.goto(origin + '/profile?section=circle');
    await expect(bRow().getByText('Online', { exact: true })).toBeVisible();
    await expect(aRow().getByText('Online', { exact: true })).toBeVisible();
    await bPage.reload();
    await expect(aRow().getByText('Online', { exact: true })).toBeVisible();
    await bPage.getByRole('button', { name: `View ${a.fullName}’s profile` }).click();
    dialog = bPage.getByRole('dialog');
    await expect(dialog.getByText('Connection details', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Not available', { exact: true })).toHaveCount(0);
    await expect(dialog.getByText(a.email, { exact: true })).toHaveCount(0);
    await bPage.screenshot({ path: '/tmp/sehaty-circle-live-profile.png', fullPage: true });

    await aPage.getByRole('button', { name: `More actions for ${b.fullName}` }).click();
    await aPage.getByRole('menuitem', { name: 'Remove connection' }).click();
    await aPage.getByRole('dialog').getByRole('button', { name: 'Remove connection', exact: true }).click();
    await expect(bPage.getByRole('dialog')).toHaveCount(0);
    await expect(bPage.getByText('Your circle starts here', { exact: true })).toBeVisible();
    const prior = bEvents.length;
    await aPage.close();
    await expect.poll(async () => (await gateway.getOnlineUserIds([a.id])).length).toBe(0);
    await gateway.notifyPresenceChange(a.id);
    await bPage.waitForTimeout(100);
    expect(bEvents).toHaveLength(prior);
    expect(cEvents).toEqual([]);
    console.log('PASS real Chrome: request/accept, two patient sessions, live online/offline, multi-tab, reconnect, real dates, removal and unrelated-user privacy');
  } finally {
    await browser?.close();
    await vite.close();
    await prisma.user.deleteMany({ where: { id: { in: users } } });
  }
};
