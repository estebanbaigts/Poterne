// Parcours réel (sans mode capture) : ouverture, puis défilement jusqu'à une étape.
// Usage : node scripts/live.mjs <dossier> [progression=2.5] [--reduced]
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
const [out = 'shots-live', target = '2.5'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const reduced = process.argv.includes('--reduced');
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 5196 }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${url}?q=medium`);
await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'), null, { timeout: 60000 });
await page.screenshot({ path: `${out}/live-0-open.png` });
await page.waitForTimeout(2600);
await page.screenshot({ path: `${out}/live-1-intro-done.png` });
await page.evaluate((p) => window.scrollTo(0, window.__poterne.scroll.scrollFor(p)), Number(target));
await page.waitForFunction((p) => Math.abs(window.__poterne.scroll.value - p) < 0.01, Number(target), { timeout: 120000 });
await page.screenshot({ path: `${out}/live-2-scrolled-${target}.png` });
console.log('erreurs :', errors.length ? errors : 'aucune');
await browser.close();
await server.close();
