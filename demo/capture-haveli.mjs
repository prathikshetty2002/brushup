/**
 * Takes the website screenshots of Brushup running on the Kesar Mahal example (examples/haveli), at 2x.
 * Everything is real: Chrome drives the page and the edits are written to the example's source. It runs on a
 * throwaway copy of the example with its own git repo, so the Changes tab shows a real diff.
 *
 * Prerequisites: `npm install` in examples/haveli, Google Chrome.
 *   node demo/capture-haveli.mjs          # writes demo/out/haveli-shots/*.png
 */
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, '..', 'examples', 'haveli');
const OUT = path.join(HERE, 'out', 'haveli-shots');
const CHROME = process.env.CHROME ?? '/usr/bin/google-chrome-stable';
const PORT = 5304;
const URL = `http://localhost:${PORT}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

/* Stage a copy of the example as its own git repo, and run its dev server. */
const STAGE = await mkdtemp(path.join(tmpdir(), 'brushup-haveli-'));
for (const f of ['src', 'public', 'index.html', 'package.json', 'tsconfig.json', 'vite.config.ts']) await cp(path.join(APP, f), path.join(STAGE, f), { recursive: true });
await symlink(path.join(APP, 'node_modules'), path.join(STAGE, 'node_modules'), 'dir');
const git = (...args) => execFileSync('git', ['-c', 'user.name=demo', '-c', 'user.email=demo@example.com', ...args], { cwd: STAGE, stdio: 'ignore' });
execFileSync('sh', ['-c', 'printf "node_modules\\n.brushup\\n" > .gitignore'], { cwd: STAGE });
git('init', '-q');
git('add', '-A');
git('commit', '-q', '-m', 'Kesar Mahal');
const vite = spawn(path.join(APP, 'node_modules', '.bin', 'vite'), ['--port', String(PORT), '--strictPort'], { cwd: STAGE, stdio: 'ignore', detached: true });
for (let i = 0; i < 100 && !(await fetch(URL).then((r) => r.ok).catch(() => false)); i++) await sleep(200);

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
await context.addInitScript(() => { try { localStorage.clear(); } catch { /* none */ } });
const page = await context.newPage();

const shot = async (name) => {
  await sleep(600);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log('saved', name);
};
const open = async () => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.locator('[data-tab=style]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await sleep(900);
};
const tab = async (name) => {
  await page.locator(`[data-tab=${name}]`).click();
  await sleep(600);
};
const retype = async (locator, text) => {
  await locator.scrollIntoViewIfNeeded();
  await sleep(300);
  await locator.dblclick();
  await sleep(300);
  await page.keyboard.press('Control+A');
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await sleep(1500);
};

/* 1. Edit: retype the headline, then select it again so the Style tab shows. */
await open();
const headline = page.locator('h1:visible').first();
await retype(headline, 'Sleep inside a sandstone palace.');
await page.keyboard.press('Escape');
await sleep(400);
await headline.click();
await sleep(800);
await shot('edit');

/* 2. Notes: a request that needs real code, pinned on the booking bar, and the notes file Claude reads. */
await page.locator('#book form').scrollIntoViewIfNeeded();
await sleep(400);
await page.locator('#book form').click({ position: { x: 6, y: 6 } });
await sleep(500);
await page.keyboard.press('n');
await sleep(400);
await page.locator('textarea').fill('Turn Arrive and Leave into a real date picker. Block past dates, show the price per night under each day, and update the total when the dates change.');
await page.getByRole('button', { name: 'Save note' }).click();
await sleep(1200);
await tab('notes');
await page.evaluate(() => window.scrollBy(0, 240));
await sleep(600);
await shot('notes');
await cp(path.join(STAGE, '.brushup', 'notes.md'), path.join(OUT, 'notes.md')).catch(() => console.log('no notes.md'));

/* 3. Checks: the contrast problem under the booking bar, opened. */
await open();
await tab('a11y');
const contrast = page.locator('.a11yhead', { hasText: /contrast/i }).first();
await contrast.click();
await sleep(500);
await page.locator('#book p').scrollIntoViewIfNeeded();
await sleep(500);
await shot('checks');

/* 4. Changes: one clean edit on a fresh page, then the diff Brushup wrote. */
await open();
await retype(page.locator('#top a:visible', { hasText: 'See the rooms' }), 'Choose your room');
await page.keyboard.press('Escape');
await page.evaluate(() => window.scrollTo(0, 0));
await tab('changes');
await sleep(800);
await page.locator('.chfile summary').first().click();
await sleep(600);
await shot('changes');

await browser.close();
try { process.kill(-vite.pid); } catch { vite.kill(); }
await rm(STAGE, { recursive: true, force: true });
console.log('done');
