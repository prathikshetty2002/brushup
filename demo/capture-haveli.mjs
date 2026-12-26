/**
 * Takes the website screenshots of Brushup running on the Kesar Mahal example (examples/haveli), at 3x.
 * Everything is real: Chrome drives the page and the edits are written to the example's source. It runs on a
 * throwaway copy of the example with its own git repo, so the diffs it prints are real.
 *
 * Prerequisites: `npm install` in examples/haveli, Google Chrome.
 *   node demo/capture-haveli.mjs          # writes demo/out/haveli-shots/*.png
 */
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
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
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3, colorScheme: 'light', reducedMotion: 'reduce' });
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

/* Each shot is a tight crop of the page, plus the text Brushup wrote for it, which the website shows as real text. */
const crop = async (name, box, pad) => {
  await sleep(600);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), clip: { x: box.x - pad[3], y: box.y - pad[0], width: box.width + pad[1] + pad[3], height: box.height + pad[0] + pad[2] } });
  console.log('saved', name);
};
const diff = (name) => {
  console.log(`--- ${name}\n${execFileSync('git', ['diff', '-U0'], { cwd: STAGE, encoding: 'utf8' })}`);
  git('checkout', '--', 'src');
};

/* 1. Edit: a section heading on a plain background, retyped and selected. A wide window keeps the panel off the crop. */
await page.setViewportSize({ width: 1800, height: 900 });
await open();
const heading = page.locator('#experiences h2');
await retype(heading, 'Days in the dunes, dinners on the roof.');
await page.keyboard.press('Escape');
await heading.click();
await shot('edit-full');
const h = await heading.boundingBox();
await crop('edit', { ...h, width: 574, height: 254 }, [92, -30, -92, 30]);
diff('edit');
await page.setViewportSize({ width: 1440, height: 900 });

/* 2. Checks: the contrast problem under the booking bar, opened, then fixed. */
await open();
await tab('a11y');
const contrast = page.locator('.a11yhead', { hasText: /contrast/i }).first();
await contrast.click();
await sleep(500);
await shot('checks-full');
await crop('checks', await contrast.boundingBox(), [0, 0, 105, 0]);
await page.locator('.a11ybody .apply').first().click();
await sleep(1500);
diff('checks');

/* 3. Notes: a request that needs real code, pinned on a room's price, and the notes file Claude reads. */
await open();
const body = page.locator('#rooms article').nth(1).locator('> div');
await body.scrollIntoViewIfNeeded();
await page.evaluate(() => window.scrollBy(0, 240));
await sleep(400);
const price = await body.locator('> div').boundingBox();
await page.mouse.click(price.x + price.width * 0.55, price.y + price.height / 2);
await sleep(500);
await page.keyboard.press('n');
await sleep(400);
await page.locator('textarea').fill('Show the total for the dates picked in the booking bar.');
await page.getByRole('button', { name: 'Save note' }).click();
await sleep(1200);
await shot('notes-full');
const card = await body.boundingBox();
await crop('notes', { ...card, height: 177 }, [-10, 16, 10, 16]);
console.log(await readFile(path.join(STAGE, '.brushup', 'notes.md'), 'utf8').catch(() => 'no notes.md'));

await browser.close();
try { process.kill(-vite.pid); } catch { vite.kill(); }
await rm(STAGE, { recursive: true, force: true });
console.log('done');
