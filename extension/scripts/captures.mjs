// Captures pour la documentation : bandeau après remplacement, réponse remise
// en clair, fenêtre de l'extension. Sur la page d'essai, pas sur le vrai site.
// Usage : npm run build && node scripts/captures.mjs [dossier=docs]

import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, process.argv[2] ?? 'docs');
mkdirSync(out, { recursive: true });
const dist = join(root, 'dist');
const fixture = readFileSync(join(root, 'tests/e2e/fixtures/chatgpt.html'), 'utf8');

const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1100, height: 640 },
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
await context.route('https://chatgpt.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture }));
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
const id = new URL(worker.url()).host;

const page = await context.newPage();
await page.goto('https://chatgpt.com/');
await page.waitForSelector('#poterne-style', { state: 'attached' });
await page.locator('#prompt-textarea').click();
await page.keyboard.insertText('Rédige un mail pour Marie Lefèvre (marie.lefevre@example.com, 06 12 34 56 78) : remboursement sur FR76 3000 6000 0112 3456 7890 189.');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('#prompt-textarea')?.textContent?.includes('[NOM_1]'));
await page.waitForTimeout(400);
await page.screenshot({ path: join(out, '1-avant-envoi.png') });

await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('[data-message-author-role="assistant"]')?.textContent?.includes('Marie Lefèvre'));
await page.waitForTimeout(900);
await page.screenshot({ path: join(out, '2-reponse-en-clair.png') });

const popup = await context.newPage();
await popup.setViewportSize({ width: 360, height: 600 });
await popup.goto(`chrome-extension://${id}/popup.html`);
await popup.locator('#reveal').click();
await popup.waitForTimeout(200);
await popup.screenshot({ path: join(out, '3-fenetre.png'), fullPage: true });

const options = await context.newPage();
await options.setViewportSize({ width: 900, height: 900 });
await options.goto(`chrome-extension://${id}/options.html`);
await options.waitForTimeout(200);
await options.screenshot({ path: join(out, '4-reglages.png'), fullPage: true });

await context.close();
console.log('Captures dans', out);
