// Étiquettes HTML projetées depuis des points 3D, réduites avec la distance.
// Chaque étiquette n'apparaît qu'autour des étapes qui la concernent.

import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math.js';

const _v = new THREE.Vector3();
const _c = new THREE.Vector3();

export class Labels {
  constructor(root) {
    this.root = root;
    this.items = [];
  }

  // anchor : Vector3 ou fonction (out) => Vector3.
  add({ kind = '', kicker = '', main = '', sub = '', anchor, steps, refDist = 12, minScale = 0.62, maxScale = 1.08 }) {
    const el = document.createElement('div');
    el.className = `label ${kind ? `label--${kind}` : ''}`;
    const box = document.createElement('div');
    box.className = 'label__box';
    if (kicker) box.insertAdjacentHTML('beforeend', `<span class="label__kicker">${kicker}</span>`);
    if (main) box.insertAdjacentHTML('beforeend', `<span class="label__main">${main}</span>`);
    if (sub) box.insertAdjacentHTML('beforeend', `<span class="label__sub">${sub}</span>`);
    el.innerHTML = '<span class="label__dot"></span>';
    el.appendChild(box);
    this.root.appendChild(el);
    const item = { el, anchor, steps, refDist, minScale, maxScale, shown: false };
    this.items.push(item);
    return item;
  }

  update(camera, progress, width, height) {
    camera.getWorldPosition(_c);
    for (const it of this.items) {
      let w = 0;
      for (const s of it.steps) w = Math.max(w, 1 - smoothstep(0.18, 0.46, Math.abs(progress - s)));
      if (w < 0.01) {
        if (it.shown) {
          it.el.style.visibility = 'hidden';
          it.shown = false;
        }
        continue;
      }
      if (typeof it.anchor === 'function') it.anchor(_v);
      else _v.copy(it.anchor);
      const dist = _v.distanceTo(_c);
      _v.project(camera);
      const behind = _v.z > 1 || _v.z < -1;
      const x = (_v.x * 0.5 + 0.5) * width;
      const y = (-_v.y * 0.5 + 0.5) * height;
      const off = x < -40 || x > width + 40 || y < -40 || y > height + 40;
      if (behind || off) {
        if (it.shown) {
          it.el.style.visibility = 'hidden';
          it.shown = false;
        }
        continue;
      }
      const s = clamp(it.refDist / dist, it.minScale, it.maxScale);
      if (!it.shown) {
        it.el.style.visibility = 'visible';
        it.shown = true;
        it.w = it.el.offsetWidth;
      }
      // Près du bord droit, la boîte passe à gauche du point.
      const flip = x + it.w * s > width - 12;
      if (flip !== it.flip) {
        it.el.classList.toggle('label--flip', flip);
        it.flip = flip;
      }
      const tx = flip ? x - it.w + 4 : x - 4;
      it.el.style.transform = `translate3d(${tx.toFixed(1)}px, ${y.toFixed(1)}px, 0) translateY(-50%) scale(${s.toFixed(3)})`;
      it.el.style.opacity = w.toFixed(3);
    }
  }
}
