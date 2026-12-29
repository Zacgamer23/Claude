import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { serve } from '../scripts/serve-dist.mjs';

interface Site {
  url: string;
  dir: string;
  stop: () => void;
}

/** Every test gets its own copy of the production build, under a project path like GitHub Pages. */
const test = base.extend<{ site: Site }>({
  site: async ({ page }, use) => {
    const dir = mkdtempSync(join(tmpdir(), 'gym-log-'));
    cpSync('dist', dir, { recursive: true });
    const server = await serve({ dir, port: 0, base: '/some-repo/' });
    const stop = () => {
      server.closeAllConnections();
      server.close();
    };
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(String(error)));
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('ERR_CONNECTION_REFUSED')) problems.push(m.text());
    });
    await use({ url: `http://localhost:${(server.address() as AddressInfo).port}/some-repo/`, dir, stop });
    stop();
    rmSync(dir, { recursive: true });
    expect(problems).toEqual([]);
  },
});

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const machine = (page: Page, name: string) => page.getByRole('link', { name });
const weight = (scope: Page | Locator) => scope.getByLabel('Main weight in kg');
const rows = (page: Page) => page.getByRole('list', { name: 'Machines' }).getByRole('listitem');
const entries = (page: Page) => page.locator('.entry__value');

/** Adding asks only for a name. The weight goes in on the machine's own screen. */
async function add(page: Page, name: string, kg = '') {
  await button(page, 'Add machine').click();
  await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
  await expect(page.getByRole('textbox')).toHaveCount(1);
  await page.keyboard.type(name);
  await button(page, 'Add').click();
  await expect(machine(page, name)).toBeVisible();
  if (!kg) return;
  await machine(page, name).click();
  await weight(page).fill(kg);
  await button(page, 'Save').click();
  await expect(entries(page)).toHaveCount(1);
  await button(page, 'Machines').click();
  await expect(rows(page).filter({ hasText: name })).toContainText(`${kg} kg`);
}

const offlineReady = (page: Page) =>
  page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    }
  });

test('create, change, record history, undo and correct', async ({ page, site }) => {
  await page.goto(site.url);
  await expect(page.getByText('No machines yet')).toBeVisible();
  await add(page, 'Biceps Curl', '25');
  await machine(page, 'Biceps Curl').click();

  await expect(page.getByRole('group', { name: 'Additional plates' }).locator('output')).toHaveText('0');
  await expect(button(page, 'Remove one plate')).toBeDisabled();
  await button(page, 'Add one plate').click();
  await button(page, 'Edit main weight').click();
  await expect(weight(page)).toBeFocused();
  await weight(page).fill('27,5');
  await button(page, 'Save').click();
  await expect(entries(page)).toHaveText(['27.5 kg + 1 plate', '25 kg']);

  await weight(page).fill('72');
  await button(page, 'Save').click();
  await expect(entries(page)).toHaveCount(3);
  await button(page, 'Undo').click();
  await expect(entries(page)).toHaveText(['27.5 kg + 1 plate', '25 kg']);
  await expect(weight(page)).toHaveValue('27.5');

  await button(page, /^25 kg/).click();
  const dialog = page.getByRole('dialog');
  await weight(dialog).fill('22');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(entries(page)).toHaveText(['27.5 kg + 1 plate', '22 kg']);

  await button(page, 'Machines').click();
  await expect(rows(page)).toHaveText([/Biceps Curl.*27\.5 kg \+ 1 plate/]);
});

test('invalid weights are explained and not saved', async ({ page, site }) => {
  await page.goto(site.url);
  await add(page, 'Press', '45');
  await machine(page, 'Press').click();
  await weight(page).pressSequentially('abc');
  await weight(page).fill('');
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toHaveText('Enter a weight in kg.');
  await weight(page).fill('1.2.3');
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toContainText('Enter a number');
  await button(page, 'Cancel').click();
  await expect(weight(page)).toHaveValue('45');
  await expect(entries(page)).toHaveCount(1);
});

test('the first weight and plates are saved together, with no maximum to set', async ({ page, site }) => {
  await page.goto(site.url);
  await add(page, 'Press');
  await expect(rows(page)).toHaveText([/No weight yet/]);
  await machine(page, 'Press').click();
  await expect(page.getByText(/max/i)).toHaveCount(0);
  await weight(page).fill('40');
  for (let i = 0; i < 4; i++) await button(page, 'Add one plate').click();
  await button(page, 'Save').click();
  await expect(entries(page)).toHaveText(['40 kg + 4 plates']);
  await button(page, 'Machines').click();
  await expect(rows(page)).toHaveText([/40 kg \+ 4 plates/]);
});

test('leaving with an unsaved change asks first, including on a browser back', async ({ page, site }) => {
  await page.goto(site.url);
  await add(page, 'Press', '45');
  await machine(page, 'Press').click();
  await weight(page).fill('50');
  await page.goBack();
  await expect(page.getByRole('dialog')).toContainText('Press is set to 50 kg');
  await button(page, 'Keep editing').click();
  await expect(weight(page)).toHaveValue('50');
  await button(page, 'Machines').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(rows(page)).toHaveText([/50 kg/]);
  await machine(page, 'Press').click();
  await weight(page).fill('60');
  await button(page, 'Machines').click();
  await button(page, 'Don’t save').click();
  await expect(rows(page)).toHaveText([/50 kg/]);
});

test('rename, delete, and refresh on a machine', async ({ page, site }) => {
  await page.goto(site.url);
  await add(page, 'Pres');
  await machine(page, 'Pres').click();
  await expect(page.getByText('Each weight you save')).toBeVisible();
  await button(page, 'Edit machine').click();
  await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
  await page.getByLabel('Name', { exact: true }).fill('Chest Press');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Chest Press' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Chest Press' })).toBeVisible();
  await button(page, 'Delete machine').click();
  await button(page, 'Cancel').click();
  await expect(page.getByRole('heading', { name: 'Chest Press' })).toBeVisible();
  await button(page, 'Delete machine').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete machine' }).click();
  await expect(page.getByText('No machines yet')).toBeVisible();
});

test('reorder by dragging and by keyboard', async ({ page, site }) => {
  await page.goto(site.url);
  for (const name of ['A', 'B', 'C']) await add(page, `Machine ${name}`);
  await button(page, 'Organize').click();
  const from = await button(page, /Move Machine A/).boundingBox();
  const to = await button(page, /Move Machine C/).boundingBox();
  if (!from || !to) throw new Error('grips not visible');
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 20, to.y + 30, { steps: 6 });
  await page.mouse.up();
  const names = page.locator('.machine__name');
  await expect(names).toHaveText(['Machine B', 'Machine C', 'Machine A']);
  await button(page, /Move Machine C/).press('ArrowUp');
  await expect(names).toHaveText(['Machine C', 'Machine B', 'Machine A']);
  await button(page, 'Done').click();
  await page.reload();
  await expect(names).toHaveText(['Machine C', 'Machine B', 'Machine A']);
});

test('divide the list into days', async ({ page, site }) => {
  await page.goto(site.url);
  await add(page, 'Prensa');
  const day = (name: string) => page.getByRole('list', { name, exact: true }).getByRole('listitem');

  // Create a day while adding a machine.
  await button(page, 'Add machine').click();
  await page.keyboard.type('Press banca');
  await button(page, 'New day').click();
  await expect(page.getByLabel('Day name')).toBeFocused();
  await page.keyboard.type('Pecho, hombro y tríceps');
  await page.keyboard.press('Enter');
  await expect(day('Pecho, hombro y tríceps')).toHaveText([/Press banca/]);
  await expect(day('No day')).toHaveText([/Prensa/]);

  // The + beside a day adds straight to it.
  await button(page, 'Add machine to Pecho, hombro y tríceps').click();
  await page.keyboard.type('Aperturas');
  await page.keyboard.press('Enter');
  await expect(day('Pecho, hombro y tríceps')).toHaveText([/Press banca/, /Aperturas/]);

  // Create a day while organizing, and drag a machine into it.
  await button(page, 'Organize').click();
  await button(page, 'New day').click();
  await page.keyboard.type('Pierna');
  await button(page, 'Create').click();
  const from = await button(page, /Move Prensa/).boundingBox();
  const heading = await page.getByRole('heading', { name: 'Pierna' }).boundingBox();
  if (!from || !heading) throw new Error('rows not visible');
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, heading.y + 60, { steps: 8 });
  await page.mouse.up();
  await button(page, 'Move Pierna up').click();
  await button(page, 'Edit Pierna').click();
  await page.getByLabel('Day name').fill('Pierna y glúteo');
  await button(page, 'Save').click();
  await button(page, 'Done').click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Pierna y glúteo', 'Pecho, hombro y tríceps']);
  await expect(day('Pierna y glúteo')).toHaveText([/Prensa/]);

  // Change a machine's day from its own screen, then remove a day.
  await machine(page, 'Aperturas').click();
  await button(page, 'Edit machine').click();
  await button(page, 'Pierna y glúteo').click();
  await button(page, 'Save').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Pierna y glúteo');
  await button(page, 'Machines').click();
  await button(page, 'Organize').click();
  await button(page, 'Edit Pierna y glúteo').click();
  await button(page, 'Remove day').click();
  await button(page, 'Done').click();
  await expect(day('No day')).toHaveText([/Prensa/, /Aperturas/]);
  await expect(day('Pecho, hombro y tríceps')).toHaveText([/Press banca/]);
});

test('the pencil sets an optional starting resistance, kept apart from the weight', async ({ page, site }) => {
  await page.goto(site.url);
  await add(page, 'Press', '40');
  await machine(page, 'Press').click();
  const field = page.getByLabel('Starting resistance in kg');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Press');

  await button(page, 'Edit machine').click();
  await expect(field).toHaveValue('');
  await field.fill('12,555');
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await field.fill('12,5');
  await button(page, 'Save').click();
  await expect(heading).toContainText('Starting resistance 12.5 kg');
  await expect(weight(page)).toHaveValue('40');
  await expect(entries(page)).toHaveText(['40 kg']);

  await page.reload();
  await expect(heading).toContainText('Starting resistance 12.5 kg');
  await button(page, 'Edit machine').click();
  await expect(field).toHaveValue('12.5');
  await field.fill('');
  await button(page, 'Save').click();
  await expect(heading).toHaveText('Press');
});

test('every tap ticks once, before the control reacts, and the control reacts once', async ({ page, site }) => {
  await page.addInitScript(() => {
    const log: string[] = [];
    Object.assign(window, { log });
    navigator.vibrate = (pattern) => {
      log.push(`vibrate ${[pattern].flat().join(' ')}`);
      return true;
    };
    // What makes an iPhone tick: a trusted click reaching a switch that is still on the page.
    addEventListener(
      'click',
      ({ target, isTrusted }) => {
        if (target instanceof HTMLInputElement && target.hasAttribute('switch')) {
          log.push(isTrusted && target.isConnected ? 'tick' : 'silent');
        }
      },
      true,
    );
    addEventListener('submit', () => log.push('submit'), true);
  });
  const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log.splice(0));
  await page.goto(site.url);

  await button(page, 'Add machine').tap();
  expect(await log()).toEqual(['tick', 'vibrate 10']);
  await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
  await page.keyboard.type('Press');
  await button(page, 'Add').tap();
  await expect(rows(page)).toHaveCount(1);
  expect(await log()).toEqual(['tick', 'vibrate 10', 'submit', 'vibrate 12 60 24']);

  await machine(page, 'Press').tap();
  await expect(page.getByRole('heading', { name: 'Press' })).toBeVisible();
  expect(await log()).toEqual(['tick', 'vibrate 10']);
  expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(5);

  await button(page, 'Add one plate').tap();
  await button(page, 'Add one plate').tap();
  await button(page, 'Remove one plate').tap();
  expect(await log()).toEqual(['tick', 'vibrate 16', 'tick', 'vibrate 16', 'tick', 'vibrate 9']);
  await expect(page.getByRole('group', { name: 'Additional plates' }).locator('output')).toHaveText('1');

  await button(page, 'Edit main weight').tap();
  await expect(weight(page)).toBeFocused();
  await page.keyboard.type('40');
  await log();
  await button(page, 'Save').tap();
  await expect(entries(page)).toHaveText(['40 kg + 1 plate']);
  expect(await log()).toEqual(['tick', 'vibrate 10', 'submit', 'vibrate 12 60 24']);

  // Keyboards still submit, without a tick.
  await weight(page).fill('45');
  await weight(page).press('Enter');
  await expect(entries(page)).toHaveCount(2);
  expect((await log()).filter((entry) => entry === 'submit')).toHaveLength(1);
});

test('scrolling from a machine works and neither ticks nor opens it', async ({ page, site, context }) => {
  await page.goto(site.url);
  for (let i = 1; i <= 9; i++) await add(page, `Machine ${i}`);
  await page.evaluate(() => {
    document.documentElement.dataset.ticks = '0';
    addEventListener('change', () => (document.documentElement.dataset.ticks = '1'), true);
    scrollTo(0, 0);
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 450 }] });
  for (let y = 440; y >= 200; y -= 20) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 150, y }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50);
  await expect(page.locator('html')).toHaveAttribute('data-ticks', '0');
  await expect(rows(page)).toHaveCount(9);
});

test('works with the server gone: load, add, change, export and import', async ({ page, site, context }) => {
  await page.goto(site.url);
  await offlineReady(page);
  await add(page, 'Press', '45');
  site.stop();
  await expect(page.request.get(site.url)).rejects.toThrow();
  await page.close();

  const reopened = await context.newPage();
  await reopened.goto(site.url);
  await expect(machine(reopened, 'Press')).toBeVisible();
  await add(reopened, 'Curl', '20');
  await machine(reopened, 'Press').click();
  await weight(reopened).fill('50');
  await button(reopened, 'Save').click();
  await expect(entries(reopened)).toHaveText(['50 kg', '45 kg']);
  await reopened.reload();
  await expect(entries(reopened)).toHaveText(['50 kg', '45 kg']);

  await button(reopened, 'Machines').click();
  await button(reopened, 'Settings').click();
  // Take the download path; the system share sheet can't be automated.
  await reopened.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }));
  const downloading = reopened.waitForEvent('download');
  await button(reopened, 'Export backup').click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^gym-log-backup-\d{4}-\d\d-\d\d\.json$/);
  const file = readFileSync(await download.path());

  await button(reopened, 'Machines').click();
  await machine(reopened, 'Curl').click();
  await button(reopened, 'Delete machine').click();
  await reopened.getByRole('dialog').getByRole('button', { name: 'Delete machine' }).click();
  await expect(rows(reopened)).toHaveCount(1);

  await button(reopened, 'Settings').click();
  const input = reopened.locator('input[type=file]');
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
  await expect(reopened.getByRole('status')).toContainText('isn’t a Gym Log backup. Your data hasn’t changed.');
  await input.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: file });
  await expect(reopened.getByRole('dialog')).toContainText('2 machines and 3 history entries');
  await button(reopened, 'Replace').click();
  await expect(reopened.getByRole('status')).toHaveText('Restored 2 machines.');
  await button(reopened, 'Machines').click();
  await expect(rows(reopened)).toHaveText([/Press.*50 kg/, /Curl.*20 kg/]);
});

test('a new version is offered, applied, and keeps the data', async ({ page, site }) => {
  await page.goto(site.url);
  await offlineReady(page);
  await add(page, 'Press', '45');
  await expect(page.getByText('A new version is ready.')).toHaveCount(0);

  const edit = (file: string, change: (text: string) => string) => {
    const path = join(site.dir, file);
    writeFileSync(path, change(readFileSync(path, 'utf8')));
  };
  edit('index.html', (html) => html.replace('<title>Gym Log</title>', '<title>Gym Log 2</title>'));
  edit('sw.js', (js) => js.replace(/"[0-9a-f]{12}"|`[0-9a-f]{12}`/, '"new-version"'));
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
  await expect(page.getByText('A new version is ready.')).toBeVisible();
  await button(page, 'Update').click();
  await expect(page).toHaveTitle('Gym Log 2');
  await expect(machine(page, 'Press')).toBeVisible();
  expect(await page.evaluate(() => caches.keys())).toEqual(['gym-log:/some-repo/:new-version']);
});

test('is installable under the project path', async ({ page, site, context }) => {
  await page.goto(site.url);
  await offlineReady(page);
  const cdp = await context.newCDPSession(page);
  const { url, errors } = await cdp.send('Page.getAppManifest');
  expect(url).toBe(`${site.url}manifest.webmanifest`);
  expect(errors).toEqual([]);
  // Private windows can never install, so that is the one error expected here.
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([]);
  const manifest = await (await page.request.get(url)).json();
  expect(new URL(manifest.start_url, url).href).toBe(site.url);
  expect(new URL(manifest.scope, url).href).toBe(site.url);
  const icons = [...manifest.icons.map((i: { src: string }) => i.src), 'icons/apple-touch-icon.png'];
  for (const src of icons) expect((await page.request.get(new URL(src, url).href)).status()).toBe(200);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(site.url);
});

test('explains when storage can’t be opened, and recovers', async ({ page, site }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = () => {
      IDBFactory.prototype.open = open;
      throw new DOMException('denied', 'SecurityError');
    };
  });
  await page.goto(site.url);
  await expect(page.getByRole('heading', { name: 'Gym Log can’t open its storage' })).toBeVisible();
  await button(page, 'Try again').click();
  await expect(page.getByText('No machines yet')).toBeVisible();
});

test('a failed save says so and keeps what was typed', async ({ page, site }) => {
  await page.goto(site.url);
  await add(page, 'Press', '45');
  await machine(page, 'Press').click();
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await weight(page).fill('50');
  await button(page, 'Save').click();
  await expect(page.getByRole('dialog')).toContainText('out of storage space');
  await button(page, 'OK').click();
  await expect(weight(page)).toHaveValue('50');
  await expect(entries(page)).toHaveText(['45 kg']);
});

for (const [width, height] of [[320, 568], [375, 667], [430, 932], [844, 390], [1280, 800]] as const) {
  test(`fits ${width}×${height}`, async ({ page, site }) => {
    await page.setViewportSize({ width, height });
    await page.goto(site.url);
    await add(page, 'Hammer Strength Iso-Lateral Wide Chest Press Machine', '888.25');
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits()).toBe(true);
    await machine(page, 'Hammer').click();
    await button(page, 'Add one plate').click();
    await expect(button(page, 'Save')).toBeVisible();
    expect(await fits()).toBe(true);
    // "kg" stays beside the number, inside the screen.
    const unit = await page.locator('.weight__unit').boundingBox();
    const field = await page.locator('.weight__field').boundingBox();
    if (!unit || !field) throw new Error('weight not visible');
    expect(unit.x - (field.x + field.width)).toBeLessThan(16);
    expect(unit.x + unit.width).toBeLessThanOrEqual(width);
    // Nothing tappable is smaller than 44 px high.
    const small = await page.locator('button:visible').evaluateAll((all) =>
      all.filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => b.textContent),
    );
    expect(small).toEqual([]);
  });
}
