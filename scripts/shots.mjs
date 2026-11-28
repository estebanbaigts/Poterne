// Captures des 8 étapes en 1440x900 et 390x844 (WebGL logiciel via SwiftShader).
// Usage : node scripts/shots.mjs [dossier] [--steps=0,3] [--vp=desktop] [--query=a&b] [--page=v2]

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const outDir = resolve(args.find((a) => !a.startsWith('--')) ?? 'shots');
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
const steps = (opt('steps') ?? '0,1,2,3,4,5,6,7').split(',').map(Number);
const vps = (opt('vp') ?? 'desktop,mobile').split(',');
const extra = opt('query') ? `&${opt('query')}` : '';
const page_ = opt('page') ? `${opt('page')}/` : '';

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  small: { width: 720, height: 450 },
};

mkdirSync(outDir, { recursive: true });
const server = await createServer({ server: { port: 5199, strictPort: false }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

for (const vp of vps) {
  const ctx = await browser.newContext({ viewport: { width: VIEWPORTS[vp].width, height: VIEWPORTS[vp].height }, ...VIEWPORTS[vp] });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  for (const s of steps) {
    await page.goto(`${url}${page_}?capture&step=${s}${extra}`);
    await page.waitForFunction(() => window.__poterneReady === true, null, { timeout: 60000 });
    await page.waitForTimeout(150);
    const file = `${outDir}/${vp}-step${s}.png`;
    await page.screenshot({ path: file, fullPage: extra.includes('nowebgl') });
    console.log('ok', file);
  }
  const errs = logs.filter((l) => /error|warn/i.test(l));
  if (errs.length) console.log(`[${vp}] console:\n  ` + [...new Set(errs)].slice(0, 20).join('\n  '));
  await ctx.close();
}
await browser.close();
await server.close();
