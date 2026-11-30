// Enregistre la vidéo LinkedIn image par image à partir du site v2 (histoire de Thomas).
// Temps virtuel : requestAnimationFrame et performance.now sont pilotés par ce script,
// donc chaque image est calculée à 30 i/s exactement, quelle que soit la vitesse de SwiftShader.
// Le site n'est pas modifié : ses panneaux sont masqués et nos textes posés par-dessus.
//
// Usage (depuis la racine du dépôt) :
//   node promotion/video/enregistrer.mjs <dossier-images> [--brand] [--from=0] [--to=999] [--every=1]
// Puis : promotion/video/assembler.sh <dossier-images> <sortie.mp4>

import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLANS, FPS, timeline, captionAt } from './plans.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const siteRoot = resolve(here, '../../site');
const args = process.argv.slice(2);
const out = resolve(args.find((a) => !a.startsWith('--')) ?? 'frames');
const opt = (k, d) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d);
const brand = args.includes('--brand');
if (!brand) process.env.VITE_HIDE_BRAND = '1'; // version sans marque par défaut

const { createServer } = await import('vite');
const { chromium } = await import('@playwright/test');

mkdirSync(out, { recursive: true });
const server = await createServer({ root: siteRoot, configFile: resolve(siteRoot, 'vite.config.js'), server: { port: 5207 }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 540, height: 675 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.addInitScript(() => {
  let vt = 0;
  let queue = [];
  let id = 0;
  performance.now = () => vt;
  window.requestAnimationFrame = (cb) => {
    queue.push(cb);
    return ++id;
  };
  window.cancelAnimationFrame = () => {};
  window.__tick = (ms) => {
    vt += ms;
    const cbs = queue;
    queue = [];
    for (const cb of cbs) cb(vt);
  };
});

await page.goto(`${url}v2/?q=medium`);
// Laisse le site démarrer en faisant avancer le temps virtuel.
for (let i = 0; i < 4000; i++) {
  const ready = await page.evaluate(() => {
    window.__tick(16);
    return document.documentElement.classList.contains('is-ready') && !!window.__poterne;
  });
  if (ready) break;
  await page.waitForTimeout(10);
}
await page.waitForTimeout(1800); // voile d'ouverture (transition CSS en temps réel)

await page.addStyleTag({ path: resolve(here, 'overlay.css') });
await page.evaluate((plans) => {
  document.documentElement.classList.add('promo');
  const box = document.createElement('div');
  box.id = 'promo';
  box.innerHTML = plans
    .map(
      (p, i) => `<section class="cap cap--${p.kind ?? 'bas'}" data-i="${i}">
        ${p.eyebrow ? `<p class="cap__eyebrow cap__eyebrow--${p.tone ?? 'mask'}">${p.eyebrow}</p>` : ''}
        ${p.logo ? `<svg class="cap__logo" viewBox="0 0 32 32"><path d="M8 28V15a8 8 0 0 1 16 0v13"/></svg>` : ''}
        <h2 class="cap__title">${p.title}</h2>
        ${(p.body ?? []).map((b) => `<p class="cap__body">${b}</p>`).join('')}
        ${p.list ? `<ul class="cap__list">${p.list.map((l) => `<li>${l}</li>`).join('')}</ul>` : ''}
        ${p.foot ? `<p class="cap__foot">${p.foot}</p>` : ''}
      </section>`,
    )
    .join('') + '<div class="dim"></div>';
  document.body.appendChild(box);
  window.__promo = (scroll, caps, dim) => {
    window.scrollTo(0, scroll);
    box.querySelectorAll('.cap').forEach((el, i) => {
      const a = caps[i] ?? 0;
      el.style.opacity = a;
      el.style.transform = `translateY(${(1 - a) * 14}px)`;
    });
    box.querySelector('.dim').style.opacity = dim;
  };
}, PLANS);
await page.evaluate(() => document.fonts.ready);

const total = timeline.duration;
const nFrames = Math.round(total * FPS);
const from = opt('from', 0);
const to = Math.min(opt('to', nFrames - 1), nFrames - 1);
const every = opt('every', 1);
const scrollFor = await page.evaluateHandle(() => (p) => window.__poterne.scroll.scrollFor(p));

// Pré-roulage : on place la caméra sur la première étape sans enregistrer.
for (let i = 0; i < 60; i++) {
  await page.evaluate((y) => { window.__promo(y, [], 0); window.__tick(1000 / 30); }, await scrollFor.evaluate((f, p) => f(p), timeline.progressAt(0)));
}

const t0 = Date.now();
for (let f = 0; f <= to; f++) {
  const t = f / FPS;
  const y = await scrollFor.evaluate((fn, p) => fn(p), timeline.progressAt(t));
  const { caps, dim } = captionAt(t);
  await page.evaluate(([y, caps, dim]) => {
    window.__promo(y, caps, dim);
    window.__tick(1000 / 30);
  }, [y, caps, dim]);
  if (f < from || (f - from) % every) continue;
  await page.screenshot({ path: `${out}/f${String(f).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 94 });
  if (f % 60 === 0) console.log(`image ${f}/${to} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

console.log('erreurs :', errors.length ? errors : 'aucune');
await browser.close();
await server.close();
