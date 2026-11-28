// Navigation par étapes : un geste (molette, pavé tactile, glissé du doigt,
// touche) mène à l'étape voisine, avec un défilement animé de durée fixe.
// La barre de défilement reste utilisable : à l'arrêt, on se recale sur
// l'étape la plus proche.

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const INTERACTIVE = 'a, button, input, textarea, select, [contenteditable]';

export class StepNavigator {
  constructor({ count, scroll, reduced = () => false }) {
    this.count = count;
    this.scroll = scroll;
    this.reduced = reduced;
    this.target = Math.round(scroll.read());
    this.tween = null;
    this.gesture = { active: false, acc: 0, fired: false, timer: 0 };
    this.settleTimer = 0;
    this.ownScroll = false;

    window.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: true });
    window.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    window.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: true });
    window.addEventListener('scroll', () => this.onScroll(), { passive: true });
  }

  current() {
    return Math.round(this.scroll.read());
  }

  goTo(i) {
    const idx = Math.max(0, Math.min(this.count - 1, i));
    this.target = idx;
    const to = this.scroll.scrollFor(idx);
    const from = window.scrollY;
    if (Math.abs(to - from) < 1) return;
    if (this.reduced()) {
      this.ownScroll = true;
      window.scrollTo(0, to);
      requestAnimationFrame(() => (this.ownScroll = false));
      return;
    }
    const steps = Math.abs(to - from) / Math.max(1, this.scroll.scrollFor(1));
    const duration = Math.min(1500, 760 + 220 * Math.max(0, steps - 1));
    const start = performance.now();
    const tw = { from, to, start, duration };
    this.tween = tw;
    const tick = (now) => {
      if (this.tween !== tw) return;
      const k = Math.min(1, (now - start) / duration);
      this.ownScroll = true;
      window.scrollTo(0, from + (to - from) * easeInOutCubic(k));
      if (k < 1) requestAnimationFrame(tick);
      else {
        this.tween = null;
        requestAnimationFrame(() => (this.ownScroll = false));
      }
    };
    requestAnimationFrame(tick);
  }

  // fromGesture : pendant une animation, un nouveau geste n'enchaîne qu'une
  // fois l'animation à moitié faite (l'inertie ne fait pas sauter d'étapes).
  step(dir, fromGesture = false) {
    if (this.tween) {
      const k = (performance.now() - this.tween.start) / this.tween.duration;
      const sameWay = Math.sign(this.tween.to - this.tween.from) === dir;
      if (fromGesture && sameWay && k < 0.5) return;
      this.goTo(this.target + dir);
      return;
    }
    this.goTo(this.current() + dir);
  }

  // Un geste = une suite d'événements de molette sans pause de plus de 200 ms
  // (l'inertie d'un pavé tactile en fait partie) : il ne déclenche qu'une étape.
  onWheel(e) {
    if (e.ctrlKey) return; // zoom au pavé tactile
    e.preventDefault();
    const g = this.gesture;
    const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    clearTimeout(g.timer);
    g.timer = setTimeout(() => {
      g.active = false;
      g.acc = 0;
      g.fired = false;
    }, 200);
    if (!g.active || Math.sign(dy) !== Math.sign(g.acc)) {
      g.active = true;
      g.acc = 0;
      g.fired = false;
    }
    g.acc += dy;
    if (!g.fired && Math.abs(g.acc) > 24) {
      g.fired = true;
      this.step(Math.sign(g.acc), true);
    }
  }

  onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const onControl = e.target instanceof Element && e.target.closest(INTERACTIVE);
    let dir = 0;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') dir = 1;
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') dir = -1;
    else if (e.key === ' ' && !onControl) dir = e.shiftKey ? -1 : 1;
    else if (e.key === 'Home' && !onControl) return e.preventDefault(), this.goTo(0);
    else if (e.key === 'End' && !onControl) return e.preventDefault(), this.goTo(this.count - 1);
    if (!dir) return;
    e.preventDefault();
    this.step(dir);
  }

  // Un panneau de texte plus haut que sa boîte (petit écran) garde son
  // propre défilement tant qu'il n'est pas arrivé au bout.
  scrollablePanel(target, dir) {
    const panel = target instanceof Element && target.closest('.step');
    if (!panel || panel.scrollHeight <= panel.clientHeight + 2) return false;
    if (dir > 0) return panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2;
    return panel.scrollTop > 2;
  }

  onTouchStart(e) {
    if (e.touches.length !== 1) return;
    this.touch = { y: e.touches[0].clientY, x: e.touches[0].clientX, target: e.target, t: performance.now() };
  }

  onTouchMove(e) {
    if (!this.touch || e.touches.length !== 1) return;
    const dy = this.touch.y - e.touches[0].clientY;
    if (this.scrollablePanel(this.touch.target, Math.sign(dy))) return;
    e.preventDefault();
  }

  onTouchEnd(e) {
    if (!this.touch) return;
    const t = e.changedTouches[0];
    const dy = this.touch.y - t.clientY;
    const dx = this.touch.x - t.clientX;
    const target = this.touch.target;
    this.touch = null;
    if (Math.abs(dy) < 36 || Math.abs(dy) < Math.abs(dx)) return;
    if (this.scrollablePanel(target, Math.sign(dy))) return;
    this.step(Math.sign(dy), true);
  }

  // Défilement venu d'ailleurs (barre de défilement) : recalage à l'arrêt.
  onScroll() {
    if (this.ownScroll || this.tween) return;
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      if (this.tween) return;
      const p = this.scroll.read();
      const i = Math.round(p);
      if (Math.abs(p - i) > 0.01) this.goTo(i);
      else this.target = i;
    }, 260);
  }
}
