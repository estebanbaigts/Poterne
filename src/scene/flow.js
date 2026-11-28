// Flux de données : points lumineux et jetons de texte qui passent la poterne.
// Côté intérieur (z > 0) : ambre, en clair. Après le voile (z < 0) : glace,
// masqués, sauf à l'étape « problème » où maskAmt vaut 0.
// Le retour (la réponse) suit le même chemin à l'envers et redevient clair.

import * as THREE from 'three';
import { GATE, PALETTE } from '../config.js';
import { SAMPLES } from '../content.js';
import { rng, smoothstep } from '../core/math.js';
import { tokenTexture } from './textures.js';

const GATE_Z = 2.9;

// ---------- Chemin d'un flux (identique en JS et en GLSL) ----------

function cubic(out, a, b, c, d, t) {
  const it = 1 - t;
  const w0 = it * it * it;
  const w1 = 3 * it * it * t;
  const w2 = 3 * it * t * t;
  const w3 = t * t * t;
  out.set(
    a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3,
    a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3,
    a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3,
  );
  return out;
}

const _e = new THREE.Vector3();
const _x = new THREE.Vector3();
const _c0 = new THREE.Vector3();
const _c1 = new THREE.Vector3();
const _c2 = new THREE.Vector3();
const _c3 = new THREE.Vector3();

function lane(S, D, lx, ly) {
  _e.set(lx, ly, GATE_Z);
  _x.set(lx, ly, -GATE_Z);
  return { la: S.distanceTo(_e) * 1.18, lb: GATE_Z * 2, lc: D.distanceTo(_x) * 1.25 };
}

export function flowPoint(out, S, D, lx, ly, meta, t) {
  const { la, lb, lc } = meta;
  const L = la + lb + lc;
  const u = t * L;
  _e.set(lx, ly, GATE_Z);
  _x.set(lx, ly, -GATE_Z);
  if (u < la) {
    const k = u / la;
    _c0.set(S.x, S.y + 2.6, S.z - 2);
    _c1.set(lx, ly + 0.4, GATE_Z + Math.min(10, (S.z - GATE_Z) * 0.5));
    return cubic(out, S, _c0, _c1, _e, k);
  }
  if (u < la + lb) {
    return out.lerpVectors(_e, _x, (u - la) / lb);
  }
  const k = (u - la - lb) / lc;
  _c2.set(lx, ly, -GATE_Z - Math.min(12, lc * 0.12));
  _c3.set(D.x * 0.7, D.y + 14 + lc * 0.06, D.z * 0.55);
  return cubic(out, _x, _c2, _c3, D, k);
}

const PATH_GLSL = /* glsl */ `
  vec3 cubicB(vec3 a, vec3 b, vec3 c, vec3 d, float t) {
    float it = 1.0 - t;
    return a * it * it * it + b * 3.0 * it * it * t + c * 3.0 * it * t * t + d * t * t * t;
  }
  vec3 flowPoint(vec3 S, vec3 D, vec2 ln, vec3 meta, float t) {
    float L = meta.x + meta.y + meta.z;
    float u = t * L;
    vec3 E = vec3(ln.x, ln.y, ${GATE_Z.toFixed(2)});
    vec3 X = vec3(ln.x, ln.y, -${GATE_Z.toFixed(2)});
    if (u < meta.x) {
      float k = u / meta.x;
      vec3 c0 = vec3(S.x, S.y + 2.6, S.z - 2.0);
      vec3 c1 = vec3(ln.x, ln.y + 0.4, ${GATE_Z.toFixed(2)} + min(10.0, (S.z - ${GATE_Z.toFixed(2)}) * 0.5));
      return cubicB(S, c0, c1, E, k);
    }
    if (u < meta.x + meta.y) return mix(E, X, (u - meta.x) / meta.y);
    float k = (u - meta.x - meta.y) / meta.z;
    vec3 c2 = vec3(ln.x, ln.y, -${GATE_Z.toFixed(2)} - min(12.0, meta.z * 0.12));
    vec3 c3 = vec3(D.x * 0.7, D.y + 14.0 + meta.z * 0.06, D.z * 0.55);
    return cubicB(X, c2, c3, D, k);
  }
`;

const AMBER = new THREE.Color(PALETTE.clear);
const ICE = new THREE.Color(PALETTE.masked);

// ---------- Particules ----------

function buildParticles({ count, sources, dests, seed, reverse, size, speed }) {
  const r = rng(seed);
  const aS = new Float32Array(count * 3);
  const aD = new Float32Array(count * 3);
  const aLane = new Float32Array(count * 2);
  const aMeta = new Float32Array(count * 3);
  const aSeed = new Float32Array(count * 2);
  const S = new THREE.Vector3();
  const D = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    S.copy(r.pick(sources));
    S.x += r.range(-0.6, 0.6);
    S.y += r.range(-0.3, 0.3);
    D.copy(r.pick(dests));
    D.x += r.range(-1.6, 1.6);
    D.y += r.range(-1.2, 1.2);
    D.z += r.range(-1.6, 1.6);
    // Couloir dans la porte : disque aplati, plus dense au centre.
    const a = r() * Math.PI * 2;
    const rad = Math.sqrt(r()) * 0.95;
    const lx = Math.cos(a) * rad * (GATE.halfWidth - 0.35);
    const ly = 1.75 + Math.sin(a) * rad * 1.25;
    const m = lane(S, D, lx, ly);
    aS.set([S.x, S.y, S.z], i * 3);
    aD.set([D.x, D.y, D.z], i * 3);
    aLane.set([lx, ly], i * 2);
    aMeta.set([m.la, m.lb, m.lc], i * 3);
    aSeed.set([r(), r()], i * 2);
  }
  const geo = new THREE.BufferGeometry();
  // Position fictive : le calcul se fait dans le shader.
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aS', new THREE.BufferAttribute(aS, 3));
  geo.setAttribute('aD', new THREE.BufferAttribute(aD, 3));
  geo.setAttribute('aLane', new THREE.BufferAttribute(aLane, 2));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(aMeta, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 2));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 20, -60), 260);

  const uniforms = {
    uTime: { value: 0 },
    uMask: { value: 1 },
    uScale: { value: 600 },
    uSize: { value: size },
    uSpeed: { value: speed },
    uReverse: { value: reverse ? 1 : 0 },
    uAmber: { value: AMBER.clone().multiplyScalar(2.2) },
    uIce: { value: ICE.clone().multiplyScalar(2.0) },
    uOpacity: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aS;
      attribute vec3 aD;
      attribute vec2 aLane;
      attribute vec3 aMeta;
      attribute vec2 aSeed;
      uniform float uTime;
      uniform float uMask;
      uniform float uScale;
      uniform float uSize;
      uniform float uSpeed;
      uniform float uReverse;
      uniform vec3 uAmber;
      uniform vec3 uIce;
      varying vec3 vColor;
      varying float vAlpha;
      ${PATH_GLSL}
      void main() {
        float L = aMeta.x + aMeta.y + aMeta.z;
        float sp = uSpeed * (0.8 + 0.4 * aSeed.y);
        float t = fract(aSeed.x + uTime * sp / L);
        if (uReverse > 0.5) t = 1.0 - t;
        vec3 p = flowPoint(aS, aD, aLane, aMeta, t);
        float wob = 1.0 - smoothstep(0.0, 6.0, abs(p.z));
        p.x += sin(uTime * 1.7 + aSeed.y * 30.0) * 0.18 * (1.0 - wob);
        p.y += cos(uTime * 1.3 + aSeed.x * 20.0) * 0.14 * (1.0 - wob);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float outside = smoothstep(0.35, -0.35, p.z);
        vec3 col = mix(uAmber, uIce, outside * uMask);
        // Éclair au passage du voile.
        col *= 1.0 + 2.2 * exp(-p.z * p.z * 6.0) * uMask;
        vColor = col;
        vAlpha = smoothstep(0.0, 0.035, t) * (1.0 - smoothstep(0.94, 1.0, t)) * (1.0 - smoothstep(160.0, 340.0, -mv.z)) * smoothstep(1.2, 4.5, -mv.z);
        gl_PointSize = clamp(uSize * (0.6 + aSeed.y * 0.8) * uScale / -mv.z, 1.0, 16.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float core = exp(-d * d * 38.0);
        float halo = smoothstep(0.5, 0.0, d) * 0.35;
        gl_FragColor = vec4(vColor, (core + halo) * vAlpha * uOpacity);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = reverse ? 'flow-return' : 'flow-out';
  return { points: pts, uniforms };
}

// ---------- Jetons de texte ----------

export class Token {
  constructor(sample, { reverse, kicker = '' }) {
    this.sample = sample;
    this.clear = tokenTexture(sample.clear, 'clear', kicker);
    this.mask = tokenTexture(sample.mask, 'mask', kicker);
    this.mat = new THREE.SpriteMaterial({ map: this.clear.texture, transparent: true, depthWrite: false, fog: true });
    this.sprite = new THREE.Sprite(this.mat);
    this.sprite.renderOrder = 5;
    this.flip = 0; // 0 = clair, 1 = masqué
    this.reverse = reverse;
    this.height = 0.42;
    this.showing = 'clear';
  }

  setFace(face) {
    if (this.showing === face) return;
    this.showing = face;
    this.mat.map = face === 'clear' ? this.clear.texture : this.mask.texture;
    this.mat.needsUpdate = true;
  }

  // wantMasked : 0 ou 1 ; flip suit avec une petite animation de retournement.
  apply(wantMasked, dt, instant) {
    if (instant) this.flip = wantMasked;
    else {
      const step = dt / 0.38;
      this.flip = this.flip < wantMasked ? Math.min(wantMasked, this.flip + step) : Math.max(wantMasked, this.flip - step);
    }
    const face = this.flip > 0.5 ? 'mask' : 'clear';
    this.setFace(face);
    const asp = face === 'clear' ? this.clear.aspect : this.mask.aspect;
    const squash = Math.abs(Math.cos(this.flip * Math.PI));
    this.sprite.scale.set(this.height * asp * Math.max(0.04, squash), this.height, 1);
  }

  dispose() {
    this.clear.texture.dispose();
    this.mask.texture.dispose();
    this.mat.dispose();
  }
}

export function buildFlow({ quality, sources, beacons }) {
  const group = new THREE.Group();
  group.name = 'flow';
  const dests = beacons.map((b) => b.clone());

  const out = buildParticles({ count: quality.particles, sources, dests, seed: 41, reverse: false, size: 0.1, speed: 6.5 });
  const back = buildParticles({
    count: Math.round(quality.particles * 0.32),
    sources,
    dests,
    seed: 43,
    reverse: true,
    size: 0.085,
    speed: 5.2,
  });
  group.add(out.points, back.points);

  // Jetons : départ proche de la porte, ils se fondent dans le flux plus loin.
  const r = rng(51);
  const tokens = [];
  const nOut = quality.tokens;
  const nBack = Math.max(3, Math.round(nOut * 0.35));
  for (let i = 0; i < nOut + nBack; i++) {
    const reverse = i >= nOut;
    const sample = SAMPLES[i % SAMPLES.length];
    const tk = new Token(sample, { reverse });
    const side = r() < 0.5 ? -1 : 1;
    tk.S = new THREE.Vector3(side * r.range(2, 9), r.range(1.4, 3.0), r.range(12, 26));
    const b = r.pick(dests);
    tk.D = new THREE.Vector3(b.x * 0.3, r.range(5, 9), -36 + r.range(-4, 4));
    const a = r() * Math.PI * 2;
    tk.lx = Math.cos(a) * 0.6;
    tk.ly = 1.9 + Math.sin(a) * 0.7;
    tk.meta = lane(tk.S, tk.D, tk.lx, tk.ly);
    tk.L = tk.meta.la + tk.meta.lb + tk.meta.lc;
    tk.phase = (i < nOut ? i / nOut : (i - nOut) / nBack) + r.range(-0.02, 0.02);
    tk.speed = reverse ? 2.7 : 3.1;
    tk.bob = r() * 10;
    group.add(tk.sprite);
    tokens.push(tk);
  }

  // Spécimens de l'étape 3 : six jetons en colonne, placés dans le cadre de
  // la caméra de cette étape (voir layoutSpecimens).
  const specimens = SAMPLES.slice(0, 6).map((s) => {
    const tk = new Token(s, { reverse: false, kicker: s.type });
    tk.height = 0.5;
    tk.base = new THREE.Vector3();
    tk.sprite.center.set(0, 0.5);
    tk.sprite.renderOrder = 6;
    group.add(tk.sprite);
    return tk;
  });

  const tmp = new THREE.Vector3();

  return {
    group,
    tokens,
    specimens,
    uniforms: [out.uniforms, back.uniforms],
    setScale(scale) {
      out.uniforms.uScale.value = back.uniforms.uScale.value = scale;
    },
    setCount(fraction) {
      out.points.geometry.setDrawRange(0, Math.round(quality.particles * fraction));
      back.points.geometry.setDrawRange(0, Math.round(quality.particles * 0.32 * fraction));
    },
    update(t, dt, { mask, specimenWeight, tokenWeight, instant, cam }) {
      for (const u of [out.uniforms, back.uniforms]) {
        u.uTime.value = t;
        u.uMask.value = mask;
      }
      const masking = mask > 0.5 ? 1 : 0;
      for (const tk of tokens) {
        let k = (tk.phase + (t * tk.speed) / tk.L) % 1;
        if (tk.reverse) k = 1 - k;
        flowPoint(tmp, tk.S, tk.D, tk.lx, tk.ly, tk.meta, k);
        tmp.y += Math.sin(t * 1.4 + tk.bob) * 0.06;
        tk.sprite.position.copy(tmp);
        const outside = tmp.z < -0.05 ? 1 : 0;
        tk.apply(outside * masking, dt, instant);
        const fade = smoothstep(0, 0.05, k) * (1 - smoothstep(0.82, 0.97, k));
        // S'efface quand la caméra passe tout près (traversée de la porte).
        const near = cam ? smoothstep(1.6, 4.2, tmp.distanceTo(cam)) : 1;
        tk.mat.opacity = fade * tokenWeight * near;
        tk.sprite.visible = tk.mat.opacity > 0.01;
      }
      specimens.forEach((tk, i) => {
        // Démonstration : chaque spécimen se retourne à son tour.
        const cyc = (t * 0.32 + i * 0.16) % 1;
        const want = cyc > 0.12 && cyc < 0.62 ? 1 : 0;
        tk.apply(want, dt, instant);
        tk.sprite.position.set(tk.base.x, tk.base.y + Math.sin(t * 1.1 + i) * 0.06, tk.base.z);
        tk.mat.opacity = specimenWeight;
        tk.sprite.visible = specimenWeight > 0.01;
      });
    },
    // Colonne de spécimens à droite de l'axe de visée de l'étape 3.
    layoutSpecimens(key, portrait) {
      const f = new THREE.Vector3().subVectors(key.l, key.p).normalize();
      const right = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(right, f).normalize();
      const dist = portrait ? 9.5 : 10.5;
      const x0 = portrait ? -1.45 : 0.9;
      const y0 = portrait ? 2.25 : 1.6;
      const gap = portrait ? 0.62 : 0.64;
      specimens.forEach((tk, i) => {
        tk.height = portrait ? 0.46 : 0.5;
        tk.base
          .copy(key.p)
          .addScaledVector(f, dist + (i % 2) * 0.4)
          .addScaledVector(right, x0 + (i % 2) * 0.25)
          .addScaledVector(up, y0 - i * gap);
      });
    },
  };
}

// ---------- Voile de la poterne ----------

export function buildVeil() {
  const hw = GATE.halfWidth - 0.02;
  const s = GATE.spring;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -0.05);
  shape.lineTo(hw, -0.05);
  shape.lineTo(hw, s);
  shape.absarc(0, s, hw, 0, Math.PI, false);
  shape.lineTo(-hw, -0.05);
  const geo = new THREE.ShapeGeometry(shape, 32);
  const uniforms = { uTime: { value: 0 }, uMask: { value: 1 }, uColor: { value: ICE.clone() } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uMask;
      uniform vec3 uColor;
      varying vec2 vP;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
      void main() {
        float hw = ${hw.toFixed(3)};
        float s = ${s.toFixed(3)};
        float d = vP.y < s ? hw - abs(vP.x) : hw - length(vec2(vP.x, vP.y - s));
        d = min(d, vP.y + 0.05);
        float rim = exp(-max(d, 0.0) * 5.0);
        float lines = 0.5 + 0.5 * sin(vP.y * 46.0 - uTime * 5.0);
        float n = n2(vP * 3.2 + vec2(0.0, -uTime * 0.6)) * n2(vP * 7.0 + uTime * 0.4);
        float ripple = 0.5 + 0.5 * sin(length(vP - vec2(0.0, 1.8)) * 8.0 - uTime * 3.2);
        float band = exp(-pow((vP.y - mod(uTime * 1.4, 6.0) + 0.6) * 2.4, 2.0));
        float a = 0.05 + 0.5 * rim + 0.10 * lines * n + 0.07 * ripple * n + 0.22 * band;
        gl_FragColor = vec4(uColor * 1.7, a * uMask);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, 0);
  mesh.renderOrder = 4;
  mesh.name = 'veil';
  return { mesh, uniforms };
}
