// Version 2 : l'histoire de Thomas. Même mécanique que la version 1
// (défilement lissé → caméra, écran, flux, panneaux, étiquettes).

import '../styles.css';
import { NAME, STEP_SCROLL } from '../config.js';
import { clamp } from '../core/math.js';
import { FrameMeter, detectQuality, isMobileLayout, lowerTier } from '../core/quality.js';
import { ScrollProgress, plateau } from '../core/scroll.js';
import { CameraRig } from '../camera/rig.js';
import { loadCanvasFonts } from '../scene/textures.js';
import { Labels } from '../ui/labels.js';
import { Panels } from '../ui/panels.js';
import { StepNavigator } from '../ui/stepnav.js';
import { playIntro, prepareIntro, skipIntro } from '../ui/intro.js';
import { STEPS_V2 } from './content.js';
import { KEYS_V2, PORTRAIT_V2 } from './keys.js';
import { WorldV2 } from './world.js';

const STEP_COUNT = STEPS_V2.length;

const params = new URLSearchParams(window.location.search);
const CAPTURE = params.has('capture');
const DEBUG = params.has('debug');
const PERF = params.has('perf');
const root = document.documentElement;
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

// Captures de référence : pas de fondu d'ouverture.
if (CAPTURE) root.classList.add('is-capture');

root.style.setProperty('--track-screens', String((STEP_COUNT - 1) * STEP_SCROLL + 1));

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

function fallback(reason) {
  root.classList.add('no-webgl');
  root.classList.remove('is-3d');
  root.classList.add('is-ready');
  if (reason) console.info(`[${NAME}] mode texte :`, reason);
  window.__poterneReady = true;
  window.__poterneMode = 'text';
}

async function boot() {
  if (params.has('nowebgl') || !webglAvailable()) return fallback('WebGL indisponible');

  let reduced = motionQuery.matches || params.has('reduced');
  const intro = CAPTURE ? null : prepareIntro();
  await loadCanvasFonts();

  const canvas = document.getElementById('scene');
  let mobile = isMobileLayout();
  let quality = detectQuality(CAPTURE ? (mobile ? 'medium' : 'high') : params.get('q'));
  let world;
  try {
    world = new WorldV2(canvas, quality);
  } catch (err) {
    skipIntro(intro);
    return fallback(err);
  }
  root.classList.add('is-3d');
  window.__poterneMode = '3d';
  world.renderer.info.autoReset = false;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fallback('contexte WebGL perdu');
  });

  const rig = new CameraRig(world.camera, { keys: KEYS_V2, portrait: PORTRAIT_V2, stepCount: STEP_COUNT, parallax: 0.06, gateDamp: false, portraitFov: 14 });
  const scroll = new ScrollProgress({ smoothTime: 0.3, reduced, count: STEP_COUNT });
  // Un geste = une étape (pas en mode capture : le récit y est figé).
  const nav = CAPTURE ? null : new StepNavigator({ count: STEP_COUNT, scroll, reduced: () => reduced });
  const panels = new Panels({
    count: STEP_COUNT,
    onGoto: (i) => {
      if (nav) nav.goTo(i);
      else window.scrollTo(0, scroll.scrollFor(i));
    },
  });

  // ---------- Étiquettes ----------
  const labels = new Labels(document.getElementById('labels'));
  const server = world.stream.serverAnchor;
  labels.add({ kind: 'site', kicker: 'Au loin', main: 'Les serveurs de l’assistant', anchor: server, steps: [0], refDist: 400, minScale: 0.8, maxScale: 1 });
  labels.add({ kind: 'clear', kicker: 'Serveurs de l’assistant', main: 'Reçoivent la fiche en clair', anchor: server, steps: [3], refDist: 400, minScale: 0.85, maxScale: 1 });
  labels.add({ kind: 'mask', kicker: 'Serveurs de l’assistant', main: 'Reçoivent des étiquettes', anchor: server, steps: [6], refDist: 400, minScale: 0.85, maxScale: 1 });

  // ---------- Taille et cadrage ----------
  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    mobile = isMobileLayout();
    rig.setPortrait(mobile && h > w);
    const offset = mobile ? { x: 0, y: Math.round(h * 0.2) } : { x: Math.round(w * 0.19), y: 0 };
    world.resize(w, h, offset);
  }
  layout();
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layout, 120);
  });

  // ---------- Parallaxe ----------
  if (!CAPTURE) {
    window.addEventListener(
      'pointermove',
      (e) => {
        if (reduced || e.pointerType !== 'mouse') return;
        rig.parallaxTarget.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
      },
      { passive: true },
    );
  }

  motionQuery.addEventListener?.('change', (e) => {
    reduced = e.matches;
    scroll.reduced = reduced;
    if (reduced) rig.parallaxTarget.set(0, 0);
  });

  // ---------- Mode capture (tests de référence) ----------
  let forced = null;
  if (CAPTURE) {
    forced = clamp(Number(params.get('step') ?? 0), 0, STEP_COUNT - 1);
    scroll.set(forced);
  }

  // ---------- Débogage ----------
  let dbg = null;
  if (DEBUG) {
    dbg = document.createElement('pre');
    dbg.style.cssText =
      'position:fixed;left:8px;bottom:8px;z-index:60;margin:0;padding:8px 10px;background:rgba(0,0,0,.7);color:#9ad7ff;font:11px/1.4 ui-monospace,monospace;pointer-events:none';
    document.body.appendChild(dbg);
  }

  // ---------- Boucle ----------
  const meter = new FrameMeter();
  const perfLog = [];
  if (PERF) window.__poternePerf = perfLog;
  let last = performance.now();
  let elapsed = 0;
  let frames = 0;
  let fpsAcc = 0;
  let fpsShown = 0;
  let cutStation = null;
  let running = true;

  function frame(now) {
    if (!running) return;
    const t0 = performance.now();
    const rawMs = now - last;
    last = now;
    const dt = Math.min(rawMs / 1000, 0.1);
    const timeScale = reduced ? 0 : 1;
    elapsed += dt * timeScale;
    const t = CAPTURE ? 12 : 12 + elapsed;

    const p = forced !== null ? forced : scroll.update(dt);
    let station = plateau(p, 0.1, STEP_COUNT - 1);
    if (reduced && forced === null) {
      // Mouvement réduit : plans fixes, on coupe d'une étape à l'autre.
      const s = Math.round(p);
      if (cutStation !== null && s !== cutStation) {
        canvas.style.transition = 'opacity .18s';
        canvas.style.opacity = '0.35';
        setTimeout(() => (canvas.style.opacity = '1'), 90);
      }
      cutStation = s;
      station = s;
    }

    const instant = CAPTURE || reduced;
    rig.update(station, dt, { instant });
    const tu0 = performance.now();
    world.update({ t, dt, p, instant });
    const tu1 = performance.now();
    world.renderer.info.reset();
    world.render();
    const tr1 = performance.now();
    panels.update(p, { mobile, reduced });
    labels.update(world.camera, p, window.innerWidth, window.innerHeight);
    if (PERF) {
      const st = world.stats();
      perfLog.push({ js: performance.now() - t0, update: tu1 - tu0, render: tr1 - tu1, interval: rawMs, calls: st.calls, tris: st.tris, p });
    }

    // Qualité adaptative (jamais en mode capture).
    if (!CAPTURE && !PERF && rawMs < 200 && !document.hidden) {
      const avg = meter.push(rawMs);
      if (avg !== null && avg > 24) {
        const next = lowerTier(quality);
        if (next) {
          quality = next;
          world.applyQuality(next);
          meter.reset();
          console.info(`[${NAME}] qualité abaissée : ${next.name} (${avg.toFixed(1)} ms/image)`);
        }
      }
    }

    if (dbg) {
      frames++;
      fpsAcc += rawMs;
      if (fpsAcc > 500) {
        fpsShown = (frames * 1000) / fpsAcc;
        frames = 0;
        fpsAcc = 0;
      }
      const s = world.stats();
      dbg.textContent = `${fpsShown.toFixed(0)} i/s · ${quality.name} · dpr ${world.size.dpr}\nappels ${s.calls} · triangles ${(s.tris / 1000).toFixed(0)}k · points ${(s.points / 1000).toFixed(1)}k\nprogression ${p.toFixed(2)} · station ${station.toFixed(2)}`;
    }

    if (CAPTURE) {
      // Image figée : on s'arrête après quelques images pour des captures stables.
      captureFrames++;
      if (captureFrames >= 3) {
        window.__poterneReady = true;
        return;
      }
    }
    requestAnimationFrame(frame);
  }
  let captureFrames = 0;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      running = false;
    } else if (!running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
  });

  requestAnimationFrame((now) => {
    last = now;
    frame(now);
    requestAnimationFrame(() => {
      root.classList.add('is-ready');
      if (reduced || CAPTURE) skipIntro(intro);
      else playIntro(intro);
    });
  });

  window.__poterne = { world, rig, scroll, quality: () => quality };
}

boot().catch((err) => {
  console.error(err);
  fallback(err);
});
