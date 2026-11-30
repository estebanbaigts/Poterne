// Mesure de fluidité : défile tout le récit et relève, image par image,
// le temps JavaScript (mise à jour + envoi des commandes WebGL), l'intervalle
// entre images, les appels de dessin et les triangles.
// Attention : en conteneur, WebGL tourne sur SwiftShader (processeur) ; les
// intervalles ne disent rien d'un vrai GPU. Le temps JS et le budget de
// dessin, eux, sont représentatifs.
// Usage : node scripts/perf.mjs [--q=high,medium,low] [--vp=desktop,mobile] [--seconds=10] [--page=v2]

import { createServer } from 'vite';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const tiers = opt('q', 'high,medium,low').split(',');
const vps = opt('vp', 'desktop,mobile').split(',');
const seconds = Number(opt('seconds', '10'));
const pagePath = opt('page', '') ? `${opt('page', '')}/` : '';
const VP = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844, isMobile: true, hasTouch: true } };

const server = await createServer({ server: { port: 5197 }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pct = (arr, q) => {
  const a = [...arr].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(a.length * q))];
};
const rows = [];
for (const vp of vps) {
  for (const q of tiers) {
    const ctx = await browser.newContext({ viewport: { width: VP[vp].width, height: VP[vp].height }, ...VP[vp] });
    const page = await ctx.newPage();
    await page.goto(`${url}${pagePath}?perf&q=${q}`);
    await page.waitForFunction(() => window.__poternePerf && window.__poternePerf.length > 30, null, { timeout: 90000 });
    await page.evaluate(() => (window.__poternePerf.length = 0));
    await page.evaluate(async (secs) => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const t0 = performance.now();
      await new Promise((res) => {
        const tick = () => {
          const k = Math.min(1, (performance.now() - t0) / (secs * 1000));
          window.scrollTo(0, max * k);
          if (k < 1) requestAnimationFrame(tick);
          else setTimeout(res, 800);
        };
        tick();
      });
    }, seconds);
    const log = await page.evaluate(() => window.__poternePerf.slice());
    const js = log.map((r) => r.js);
    const iv = log.map((r) => r.interval);
    rows.push({
      vp,
      q,
      frames: log.length,
      'js moy (ms)': (js.reduce((a, b) => a + b, 0) / js.length).toFixed(2),
      'js p95 (ms)': pct(js, 0.95).toFixed(2),
      ...(log[0]?.update !== undefined ? { 'maj moy': (log.reduce((a, r) => a + r.update, 0) / log.length).toFixed(2), 'rendu moy': (log.reduce((a, r) => a + r.render, 0) / log.length).toFixed(2) } : {}),
      'intervalle moy (ms)': (iv.reduce((a, b) => a + b, 0) / iv.length).toFixed(1),
      'appels max': Math.max(...log.map((r) => r.calls)),
      'triangles max (k)': (Math.max(...log.map((r) => r.tris)) / 1000).toFixed(0),
    });
    await ctx.close();
  }
}
console.table(rows);
await browser.close();
await server.close();
