// Panneaux de texte fixes : opacité et décalage suivent la progression.
// Le rail d'étapes indique l'étape courante et permet d'y sauter.

import { STEP_COUNT } from '../config.js';
import { smoothstep } from '../core/math.js';

export class Panels {
  constructor({ onGoto, count = STEP_COUNT }) {
    this.count = count;
    this.steps = [...document.querySelectorAll('.step')];
    this.rail = [...document.querySelectorAll('.rail__item')];
    this.active = -1;
    this.state = this.steps.map(() => ({ o: -1, y: 0, vis: null }));
    this.rail.forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        onGoto(Number(a.dataset.goto));
      });
    });
    // Liens internes (marque, lien d'évitement) : même navigation.
    document.querySelectorAll('a[href^="#"]:not(.rail__item)').forEach((a) => {
      const id = a.getAttribute('href').slice(1);
      const idx = this.steps.findIndex((s) => s.id === id);
      if (idx < 0) return;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        onGoto(idx);
      });
    });
  }

  update(progress, { mobile, reduced = false }) {
    const travel = reduced ? 0 : mobile ? 30 : 40;
    this.steps.forEach((el, i) => {
      const d = progress - i;
      const o = 1 - smoothstep(0.2, 0.5, Math.abs(d));
      const y = -d * travel;
      const st = this.state[i];
      const vis = o > 0.005;
      if (vis !== st.vis) {
        el.style.visibility = vis ? 'visible' : 'hidden';
        st.vis = vis;
      }
      if (!vis) return;
      if (Math.abs(o - st.o) > 0.002) {
        el.style.opacity = o.toFixed(3);
        st.o = o;
      }
      if (Math.abs(y - st.y) > 0.2) {
        el.style.setProperty('--y', `${y.toFixed(1)}px`);
        // Cascade : chaque ligne du panneau suit avec un léger retard.
        el.style.setProperty('--d', reduced ? '0' : d.toFixed(3));
        el.style.setProperty('--ad', Math.abs(d).toFixed(3));
        st.y = y;
      }
    });
    const active = Math.max(0, Math.min(this.count - 1, Math.round(progress)));
    if (active !== this.active) {
      this.rail.forEach((a, i) => {
        a.classList.toggle('is-active', i === active);
        if (i === active) a.setAttribute('aria-current', 'step');
        else a.removeAttribute('aria-current');
      });
      this.steps.forEach((s, i) => s.setAttribute('aria-hidden', i === active ? 'false' : 'true'));
      this.active = active;
    }
    return active;
  }
}
