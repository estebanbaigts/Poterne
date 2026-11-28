// Progression du récit à partir du défilement.
// - progress : valeur continue de 0 à STEP_COUNT-1, lissée par un
//   amortissement critique (SmoothDamp, 0,6 s) ;
// - station : progress avec un plateau de lecture autour de chaque étape
//   (smootherstep), utilisée pour la caméra.

import { STEP_COUNT } from '../config.js';
import { clamp, smootherstep01 } from './math.js';

const DEFAULT_LAST = STEP_COUNT - 1;

// Amortissement critique (même formule que SmoothDamp d'Unity).
export function smoothDamp(current, target, state, smoothTime, dt) {
  const st = Math.max(0.0001, smoothTime);
  const omega = 2 / st;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (state.v + omega * change) * dt;
  state.v = (state.v - omega * temp) * exp;
  let out = target + (change + temp) * exp;
  if (target - current > 0 === out > target) {
    out = target;
    state.v = 0;
  }
  return out;
}

// Plateau : autour de chaque entier, la valeur reste fixe sur ±hold.
export function plateau(p, hold = 0.2, last = DEFAULT_LAST) {
  const c = clamp(p, 0, last);
  const i = Math.min(Math.floor(c), last - 1);
  const f = c - i;
  const g = clamp((f - hold) / (1 - 2 * hold), 0, 1);
  return i + smootherstep01(g);
}

export class ScrollProgress {
  constructor({ smoothTime = 0.6, reduced = false, count = STEP_COUNT } = {}) {
    this.last = count - 1;
    this.smoothTime = smoothTime;
    this.reduced = reduced;
    this.target = 0;
    this.value = 0;
    this.state = { v: 0 };
    this.read();
    this.value = this.target;
  }

  maxScroll() {
    const doc = document.documentElement;
    return Math.max(1, doc.scrollHeight - window.innerHeight);
  }

  read() {
    this.target = clamp((window.scrollY / this.maxScroll()) * this.last, 0, this.last);
    return this.target;
  }

  // Position de défilement (px) qui place le récit sur l'étape i.
  scrollFor(i) {
    return (clamp(i, 0, this.last) / this.last) * this.maxScroll();
  }

  update(dt) {
    this.read();
    if (this.reduced) {
      // Mouvement réduit : pas d'inertie, on suit le défilement tel quel.
      this.value = this.target;
      this.state.v = 0;
    } else {
      this.value = smoothDamp(this.value, this.target, this.state, this.smoothTime, Math.min(dt, 0.1));
    }
    return this.value;
  }

  set(p) {
    this.target = this.value = clamp(p, 0, this.last);
    this.state.v = 0;
  }
}
