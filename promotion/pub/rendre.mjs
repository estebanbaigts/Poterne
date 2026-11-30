// Rend scene.html image par image (1080x1350, 30 i/s) puis assemble le mp4.
// Usage : node promotion/pub/rendre.mjs <dossier-images> [sortie.mp4] [--every=30] [--at=1,5.5]
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const pos = args.filter((a) => !a.startsWith('--'));
const out = resolve(pos[0] ?? 'images');
const mp4 = pos[1] && resolve(pos[1]);
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const FPS = 30;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(resolve(here, 'scene.html')).href);
await page.evaluate(() => document.fonts.ready);
const duration = await page.evaluate(() => window.DURATION);

const times = opt('at')
  ? opt('at').split(',').map(Number)
  : Array.from({ length: Math.round(duration * FPS) }, (_, f) => f / FPS).filter((_, f) => f % Number(opt('every') ?? 1) === 0);
for (const t of times) {
  await page.evaluate((t) => window.render(t), t);
  const f = Math.round(t * FPS);
  await page.screenshot({ path: `${out}/f${String(f).padStart(5, '0')}.png` });
  if (f % 150 === 0) console.log(`${t.toFixed(1)} s`);
}
await browser.close();
console.log('erreurs :', errors.length ? errors : 'aucune');

if (mp4) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-pattern_type', 'glob', '-i', `${out}/f*.png`,
    '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-tune', 'animation',
    '-profile:v', 'high', '-movflags', '+faststart', mp4], { stdio: 'inherit' });
  console.log(mp4);
}
