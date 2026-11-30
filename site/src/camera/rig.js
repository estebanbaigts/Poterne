// Vol de caméra : une CatmullRomCurve3 qui passe par les points des 8 étapes
// (plus quelques points de passage pour franchir la porte et le mur),
// orientation par slerp entre les quaternions de chaque point.
// La scène est décalée à droite (ordinateur) ou vers le haut (mobile)
// avec camera.setViewOffset.

import * as THREE from 'three';
import { STEP_COUNT } from '../config.js';
import { clamp, lerp, smoothstep } from '../core/math.js';

// step : index de l'étape, absent pour un point de passage.
export const KEYS = [
  { step: 0, pos: [17, 6.2, 52], look: [-2, 6.9, 0], fov: 46 },
  { step: 1, pos: [-7, 2.3, 31], look: [-3, 7.4, -10], fov: 50 },
  { step: 2, pos: [3.6, 2.15, 7.6], look: [-0.5, 2.25, -0.5], fov: 50 },
  { pos: [0.45, 2.05, 2.6], look: [0.1, 2.1, -10], fov: 56 },
  { pos: [0.1, 2.15, -3.2], look: [-1.6, 2.3, -14], fov: 56 },
  { pos: [-1.2, 2.5, -8.5], look: [-6, 2.5, -6], fov: 54 },
  { step: 3, pos: [2.5, 3.0, -12.5], look: [-3.0, 2.7, -2.0], fov: 50 },
  { step: 4, pos: [0.8, 8.2, -38], look: [0, 9.6, 0], fov: 48 },
  { pos: [2.5, 19.5, -11], look: [-2.5, 6, 10], fov: 52 },
  { pos: [-1.5, 17, 5.5], look: [-6.5, 1.5, 6.5], fov: 52 },
  { step: 5, pos: [-5.75, 3.9, 8.75], look: [-6.75, 1.0, 6.35], fov: 42 },
  { pos: [-1.4, 2.3, 6.2], look: [0.3, 2.1, -6], fov: 54 },
  { pos: [0.1, 2.15, -2.8], look: [1.2, 2.0, -20], fov: 56 },
  { pos: [-2.5, 3.0, -4.6], look: [3, 1.2, -30], fov: 52 },
  { step: 6, pos: [-6, 5.5, -5], look: [5, 0.5, -34], fov: 50 },
  { pos: [-2, 16, -9], look: [4, 2, -70], fov: 52 },
  { step: 7, pos: [30, 46, 62], look: [-6, 2, -70], fov: 50 },
];

// Réglages pour les écrans en portrait : on recule un peu certains plans.
export const PORTRAIT = {
  0: { pos: [7, 5.5, 38], look: [-0.5, 5.2, 0] },
  1: { pos: [-6, 2.4, 36], look: [-2, 8.4, -10] },
  2: { pos: [5.2, 2.4, 11], look: [-0.2, 2.3, -0.5] },
  3: { pos: [5.5, 3.4, -15], look: [-3.5, 3.0, -2.5] },
  4: { pos: [0.8, 8.4, -50], look: [0, 9.6, 0] },
  5: { pos: [-4.2, 3.6, 11.4], look: [-6.9, 1.15, 6.4] },
  6: { pos: [-6.5, 6.5, -4], look: [4, 0.5, -34] },
  7: { pos: [30, 52, 70], look: [-6, 0, -60] },
};

const UP = new THREE.Vector3(0, 1, 0);

function quatLookAt(pos, look) {
  const m = new THREE.Matrix4().lookAt(pos, look, UP);
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

export class CameraRig {
  constructor(camera, { keys = KEYS, portrait = PORTRAIT, stepCount = STEP_COUNT, parallax = 1, gateDamp = true, portraitFov = 12 } = {}) {
    this.camera = camera;
    this.KEYS = keys;
    this.PORTRAIT = portrait;
    this.count = stepCount;
    this.parallaxAmount = parallax;
    this.gateDamp = gateDamp;
    this.portraitFov = portraitFov;
    this.portrait = false;
    this.parallax = new THREE.Vector2();
    this.parallaxTarget = new THREE.Vector2();
    this.qSmooth = new THREE.Quaternion();
    this.first = true;
    this.kick = 0;
    this.prevStation = null;
    this.build();
  }

  build() {
    const keys = this.KEYS.map((k) => {
      const o = this.portrait && k.step !== undefined ? this.PORTRAIT[k.step] : null;
      const pos = new THREE.Vector3(...(o?.pos ?? k.pos));
      const look = new THREE.Vector3(...(o?.look ?? k.look));
      return { ...k, p: pos, l: look, q: quatLookAt(pos, look) };
    });
    // Garde les quaternions dans le même hémisphère (slerp le plus court).
    for (let i = 1; i < keys.length; i++) {
      if (keys[i].q.dot(keys[i - 1].q) < 0) {
        const q = keys[i].q;
        q.set(-q.x, -q.y, -q.z, -q.w);
      }
    }
    this.keys = keys;
    this.curve = new THREE.CatmullRomCurve3(
      keys.map((k) => k.p),
      false,
      'centripetal',
    );
    this.stepIndex = [];
    keys.forEach((k, i) => {
      if (k.step !== undefined) this.stepIndex[k.step] = i;
    });
    // Longueurs d'arc cumulées pour une vitesse régulière entre deux étapes.
    const n = keys.length - 1;
    const samples = 60;
    this.arc = [];
    for (let s = 0; s < this.count - 1; s++) {
      const i0 = this.stepIndex[s];
      const i1 = this.stepIndex[s + 1];
      const tab = [0];
      const prev = this.curve.getPoint(i0 / n);
      const cur = new THREE.Vector3();
      let acc = 0;
      for (let j = 1; j <= samples; j++) {
        const idx = i0 + ((i1 - i0) * j) / samples;
        this.curve.getPoint(idx / n, cur);
        acc += cur.distanceTo(prev);
        prev.copy(cur);
        tab.push(acc);
      }
      this.arc.push({ i0, i1, tab, total: acc });
    }
  }

  setPortrait(portrait) {
    if (portrait === this.portrait) return;
    this.portrait = portrait;
    this.build();
  }

  // Index fractionnaire du point de clé pour une station donnée (0..7).
  keyIndexAt(station) {
    const s = clamp(station, 0, this.count - 1);
    const i = Math.min(Math.floor(s), this.count - 2);
    const f = s - i;
    const seg = this.arc[i];
    const target = f * seg.total;
    const tab = seg.tab;
    let j = 1;
    while (j < tab.length - 1 && tab[j] < target) j++;
    const a = tab[j - 1];
    const b = tab[j];
    const local = (j - 1 + (b > a ? (target - a) / (b - a) : 0)) / (tab.length - 1);
    return seg.i0 + (seg.i1 - seg.i0) * local;
  }

  update(station, dt, { instant = false } = {}) {
    const n = this.keys.length - 1;
    const idx = this.keyIndexAt(station);
    const pos = this.curve.getPoint(clamp(idx / n, 0, 1));
    const i0 = Math.min(Math.floor(idx), n - 1);
    const f = idx - i0;
    const k0 = this.keys[i0];
    const k1 = this.keys[i0 + 1];
    const q = new THREE.Quaternion().slerpQuaternions(k0.q, k1.q, f);
    let fov = lerp(k0.fov, k1.fov, f) + (this.portrait ? (k0.pfov ?? this.portraitFov) * (1 - f) + (k1.pfov ?? this.portraitFov) * f : 0);

    // Lissage léger de l'orientation (adoucit les changements de cap).
    if (this.first || instant) {
      this.qSmooth.copy(q);
      this.first = false;
    } else {
      const k = 1 - Math.exp(-dt / 0.09);
      this.qSmooth.slerp(q, k);
    }

    // Parallaxe à la souris (ordinateur), en repère caméra.
    const pk = 1 - Math.exp(-dt / 0.6);
    this.parallax.lerp(this.parallaxTarget, instant ? 1 : pk);
    const off = new THREE.Vector3(this.parallax.x * 0.45, -this.parallax.y * 0.25, 0).multiplyScalar(this.parallaxAmount).applyQuaternion(this.qSmooth);
    // Pas de parallaxe dans le passage de la porte (trop étroit).
    if (this.gateDamp) off.multiplyScalar(smoothstep(2.5, 6, Math.abs(pos.z)) + smoothstep(8, 12, pos.y));

    this.camera.position.copy(pos).add(off);
    this.camera.quaternion.copy(this.qSmooth);
    if (!instant && this.prevStation !== null && dt > 0) {
      const vel = Math.min(1.4, Math.abs(station - this.prevStation) / dt);
      this.kick += (vel - this.kick) * (1 - Math.exp(-dt / 0.22));
    } else {
      this.kick = 0;
    }
    this.prevStation = station;
    fov *= 1 + 0.07 * this.kick;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
