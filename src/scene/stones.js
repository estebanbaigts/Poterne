// Maçonnerie : toutes les pierres (muraille, tours, arc de la poterne,
// créneaux, pavés des chemins) dans un seul InstancedMesh.

import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GATE, WALL } from '../config.js';
import { rng } from '../core/math.js';
import { INNER_PATH, OUTER_PATH, TOWERS, WALL_SEGMENTS, pathPoint, terrainHeight } from './layout.js';

// Bruit 3D partagé par les matériaux de pierre (grain, humidité au pied).
const STONE_NOISE = /* glsl */ `
  varying vec3 vStoneWP;
  float sHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float sNoise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
`;

export function patchStone(mat, { grain = 1, damp = true } = {}) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStoneWP;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 stoneWP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          stoneWP = instanceMatrix * stoneWP;
        #endif
        vStoneWP = (modelMatrix * stoneWP).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${STONE_NOISE}`).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
        float sn = sNoise(vStoneWP * 1.6) * 0.5 + sNoise(vStoneWP * 5.1) * 0.32 + sNoise(vStoneWP * 14.0) * 0.18;
        diffuseColor.rgb *= ${(1 - 0.28 * grain).toFixed(3)} + ${(0.5 * grain).toFixed(3)} * sn;
        ${
          damp
            ? `float dampF = 1.0 - smoothstep(-0.6, 3.4, vStoneWP.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.66, 0.55), dampF * 0.85);`
            : ''
        }`,
    );
  };
  mat.customProgramCacheKey = () => `stone-${grain}-${damp}`;
  return mat;
}

function chamferedUnitBox(c = 0.055) {
  const pts = [];
  const a = 0.5 - c;
  const b = 0.5;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        pts.push(new THREE.Vector3(sx * a, sy * a, sz * b));
        pts.push(new THREE.Vector3(sx * a, sy * b, sz * a));
        pts.push(new THREE.Vector3(sx * b, sy * a, sz * a));
      }
  return new ConvexGeometry(pts);
}

const BASE = new THREE.Color(0x9a968e);
const WARM = new THREE.Color(0xa89b86);
const COOL = new THREE.Color(0x868b95);

class StoneSet {
  constructor(seed) {
    this.r = rng(seed);
    this.mats = [];
    this.cols = [];
    this.dummy = new THREE.Object3D();
    this.dummy.rotation.order = 'YXZ';
  }

  add(x, y, z, sx, sy, sz, ry = 0, rz = 0, tone = 1, rx = 0) {
    const d = this.dummy;
    d.position.set(x, y, z);
    d.rotation.set(rx, ry, rz);
    d.scale.set(sx, sy, sz);
    d.updateMatrix();
    this.mats.push(d.matrix.clone());
    const r = this.r;
    const c = BASE.clone().lerp(r() < 0.5 ? WARM : COOL, r() * 0.8);
    const t = tone * (0.6 + r() * 0.5) * (r() < 0.07 ? 0.72 : 1) * (r() < 0.04 ? 1.18 : 1);
    c.multiplyScalar(t);
    this.cols.push(c);
  }

  build(material, chamfer = true) {
    const geo = chamfer ? chamferedUnitBox() : new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.InstancedMesh(geo, material, this.mats.length);
    this.mats.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, this.cols[i]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

// ---------- Muraille ----------

const GAP = 0.05;
const T = WALL.thickness;
const H = WALL.height;
const HW = GATE.halfWidth;
const S = GATE.spring;
const JAMB = 0.85;
const R2 = HW + 0.85; // rayon extérieur des claveaux

function gateClearance(y0, y1) {
  if (y0 <= S) return HW + JAMB;
  const dy1 = y1 - S;
  const outer = dy1 >= R2 ? 0 : Math.sqrt(R2 * R2 - dy1 * dy1);
  const dy0 = y0 - S;
  const inner = dy0 >= HW + 0.06 ? 0 : Math.sqrt((HW + 0.06) ** 2 - dy0 * dy0);
  return Math.max(outer, inner);
}

function towerRadiusAt(x, z) {
  for (const t of TOWERS) {
    if (Math.hypot(t.x - x, t.z - z) < t.r - 1.2) return true;
  }
  return false;
}

function buildWallSegment(set, seg, mortar) {
  const [ax, az] = seg.a;
  const [bx, bz] = seg.b;
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const nx = -uz; // axe z local dans le monde
  const nz = ux;
  const theta = Math.atan2(-dz, dx);
  const r = set.r;
  const gateC = len / 2;
  const P = (lx, lz) => [ax + ux * lx + nx * lz, az + uz * lx + nz * lz];

  const place = (lx, y, lz, w, h, d, tone = 1) => {
    const [x, z] = P(lx, lz + r.range(-0.035, 0.035));
    if (towerRadiusAt(x, z)) return;
    set.add(x, y, z, w, h, d, theta + r.range(-0.006, 0.006), r.range(-0.01, 0.01), tone);
  };

  // Assises
  let y = -0.9;
  let row = 0;
  while (y < H - 0.05) {
    let h = r.range(0.52, 1.06);
    if (H - (y + h) < 0.45) h = H - y;
    const y0 = y;
    const y1 = y + h;
    const cy = y + h / 2;
    let lx = -r.range(0, 1.2);
    const clear = seg.gate ? gateClearance(y0, y1) : -1;
    while (lx < len) {
      let w = r.range(0.85, 2.5) * (h > 0.85 ? 1.15 : 1);
      let x0 = lx;
      let x1 = Math.min(len, lx + w);
      lx += w;
      if (seg.gate && clear > 0) {
        const g0 = gateC - clear;
        const g1 = gateC + clear;
        if (x1 > g0 && x0 < g1) {
          // Coupe la pierre de part et d'autre de l'ouverture.
          if (x0 < g0 && g0 - x0 > 0.3) place((x0 + g0) / 2, cy, 0, g0 - x0 - GAP, h - GAP, T, 1);
          if (x1 > g1 && x1 - g1 > 0.3) place((g1 + x1) / 2, cy, 0, x1 - g1 - GAP, h - GAP, T, 1);
          continue;
        }
      }
      x0 = Math.max(0, x0);
      if (x1 - x0 < 0.25) continue;
      // Les pierres basses sont plus sombres, quelques-unes plus claires.
      const tone = row < 2 ? 0.82 : 1;
      place((x0 + x1) / 2, cy, 0, x1 - x0 - GAP, h - GAP, T, tone);
    }
    y += h;
    row++;
  }

  // Créneaux côté extérieur (z local négatif).
  for (let lx = 1.4; lx < len - 1; lx += 2.5) {
    place(lx, H + 0.72, -T / 2 + 0.36, 1.35, 1.44, 0.72, 0.95);
  }
  // Parapet bas côté intérieur.
  for (let lx = 0.8; lx < len - 0.5; lx += 1.6) {
    place(lx, H + 0.28, T / 2 - 0.25, 1.5, 0.56, 0.5, 0.9);
  }

  // Mortier : volume sombre en retrait qui se voit dans les joints.
  const backs = [];
  const depth = T - 0.14;
  if (seg.gate) {
    backs.push([0, gateC - HW - 0.03, -0.9, H]);
    backs.push([gateC + HW + 0.03, len, -0.9, H]);
    backs.push([gateC - R2, gateC + R2, S + HW + 0.3, H]);
  } else {
    backs.push([0, len, -0.9, H]);
  }
  for (const [x0, x1, y0, y1] of backs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, depth), mortar);
    const [x, z] = P((x0 + x1) / 2, 0);
    m.position.set(x, (y0 + y1) / 2, z);
    m.rotation.y = theta;
    m.receiveShadow = true;
    m.castShadow = true;
    mortar.userData.meshes.push(m);
  }

  if (seg.gate) buildGate(set, P, theta, gateC, mortar);
}

function buildGate(set, P, theta, gateC, mortar) {
  const r = set.r;
  const place = (lx, y, lz, w, h, d, rz = 0, tone = 1) => {
    const [x, z] = P(lx, lz);
    set.add(x, y, z, w, h, d, theta, rz, tone);
  };
  // Piédroits : pierres en saillie, alternées longues et courtes.
  for (const side of [-1, 1]) {
    let y = -0.9;
    let k = 0;
    while (y < S - 0.05) {
      let h = r.range(0.62, 0.86);
      if (S - (y + h) < 0.35) h = S - y;
      const w = k % 2 ? JAMB + 0.4 : JAMB;
      const cx = gateC + side * (HW + w / 2);
      place(cx, y + h / 2, 0, w - GAP, h - GAP, T + 0.3, 0, 1.08);
      y += h;
      k++;
    }
  }
  // Claveaux de l'arc : vrais secteurs extrudés, clé de voûte plus forte.
  const N = 11;
  const parts = [];
  const gapA = GAP / HW;
  for (let k = 0; k < N; k++) {
    const key = k === (N - 1) / 2;
    const a0 = (k / N) * Math.PI + gapA / 2;
    const a1 = ((k + 1) / N) * Math.PI - gapA / 2;
    const ro = R2 + (key ? 0.28 : r.range(-0.06, 0.1));
    const sh = new THREE.Shape();
    sh.moveTo(Math.cos(a0) * HW, Math.sin(a0) * HW);
    sh.lineTo(Math.cos(a0) * ro, Math.sin(a0) * ro);
    sh.lineTo(Math.cos(a1) * ro, Math.sin(a1) * ro);
    sh.lineTo(Math.cos(a1) * HW, Math.sin(a1) * HW);
    sh.closePath();
    const depth = T + (key ? 0.42 : 0.26);
    const g = new THREE.ExtrudeGeometry(sh, { depth: depth - 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 1 });
    g.translate(0, 0, -(depth - 0.08) / 2);
    const col = BASE.clone().lerp(r() < 0.5 ? WARM : COOL, r() * 0.7).multiplyScalar(1.05 * (0.78 + r() * 0.3));
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  const arch = new THREE.Mesh(mergeGeometries(parts), mortar.userData.archMat);
  const [ax0, az0] = P(gateC, 0);
  arch.position.set(ax0, S, az0);
  arch.rotation.y = theta;
  arch.castShadow = true;
  arch.receiveShadow = true;
  mortar.userData.meshes.push(arch);
  // Mortier dans l'anneau de l'arc.
  const shape = new THREE.Shape();
  shape.absarc(0, 0, R2 + 0.35, 0, Math.PI, false);
  shape.absarc(0, 0, HW + 0.03, Math.PI, 0, true);
  const ring = new THREE.ExtrudeGeometry(shape, { depth: T - 0.14, bevelEnabled: false, curveSegments: 28 });
  ring.translate(0, 0, -(T - 0.14) / 2);
  const m = new THREE.Mesh(ring, mortar);
  const [x, z] = P(gateC, 0);
  m.position.set(x, S, z);
  m.rotation.y = theta;
  mortar.userData.meshes.push(m);
  // Seuil : dalles au sol dans le passage.
  for (let k = 0; k < 5; k++) {
    const lz = -T / 2 - 0.3 + (k + 0.5) * ((T + 0.6) / 5);
    place(gateC, -0.04, lz, HW * 2 - 0.06, 0.16, (T + 0.6) / 5 - GAP, 0, 0.9);
  }
}

// ---------- Tours ----------

function buildTower(set, t, mortar, roofMat) {
  const r = set.r;
  const ringDepth = 1.4;
  let y = -0.9;
  let k = 0;
  const top = t.h;
  while (y < top - 0.05) {
    let h = r.range(0.68, 0.9);
    if (top - (y + h) < 0.4) h = top - y;
    const corbel = top - y < 1.9; // dernières assises en encorbellement
    const R = t.r + (corbel ? 0.32 : 0);
    const n = Math.max(12, Math.round((Math.PI * 2 * R) / 1.55));
    const off = (k % 2) * 0.5;
    for (let i = 0; i < n; i++) {
      const phi = ((i + off) / n) * Math.PI * 2;
      const rr = R - ringDepth / 2;
      const x = t.x + Math.cos(phi) * rr;
      const z = t.z + Math.sin(phi) * rr;
      const w = (Math.PI * 2 * R) / n - GAP;
      set.add(x, y + h / 2, z, w, h - GAP, ringDepth, Math.atan2(-Math.cos(phi), -Math.sin(phi)), 0, corbel ? 1.05 : 1);
    }
    y += h;
    k++;
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(t.r - 0.08, t.r - 0.08, top + 0.9, 28), mortar);
  core.position.set(t.x, (top - 0.9) / 2, t.z);
  core.castShadow = true;
  core.receiveShadow = true;
  mortar.userData.meshes.push(core);

  if (t.roof) {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(t.r + 1.0, t.r * 2.1, 28, 1), roofMat);
    roof.position.set(t.x, top + t.r * 1.05 - 0.05, t.z);
    roof.castShadow = true;
    roofMat.userData.meshes.push(roof);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 2.2, 8), roofMat);
    fin.position.set(t.x, top + t.r * 2.1 + 0.9, t.z);
    roofMat.userData.meshes.push(fin);
  } else {
    const n = 12;
    for (let i = 0; i < n; i += 1) {
      if (i % 2) continue;
      const phi = (i / n) * Math.PI * 2;
      const rr = t.r - 0.35;
      set.add(t.x + Math.cos(phi) * rr, top + 0.7, t.z + Math.sin(phi) * rr, 1.6, 1.4, 0.7, Math.atan2(-Math.cos(phi), -Math.sin(phi)), 0, 0.95);
    }
  }
}

// ---------- Pavés ----------

function buildPaving(set, path, width, step, seedTone = 0.8) {
  const r = set.r;
  const total = path.reduce((acc, p, i) => (i ? acc + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0), 0);
  for (let d = 0; d < total; d += step) {
    const p = pathPoint(path, d / total);
    const px = -p.dz;
    const pz = p.dx;
    const across = Math.max(2, Math.round(width / 0.9));
    for (let i = 0; i < across; i++) {
      if (r() < 0.12) continue;
      const o = (i / (across - 1) - 0.5) * width + r.range(-0.12, 0.12);
      const x = p.x + px * o + r.range(-0.1, 0.1);
      const z = p.z + pz * o;
      const w = r.range(0.5, 0.76);
      const dd = r.range(0.46, 0.7);
      set.add(x, terrainHeight(x, z) - 0.01, z, w, 0.16, dd, Math.atan2(-p.dz, p.dx) + r.range(-0.2, 0.2), 0, seedTone);
    }
  }
}

export function buildMasonry({ stoneMat, mortarMat, roofMat, archMat, chamfer = true }) {
  const set = new StoneSet(11);
  mortarMat.userData.meshes = [];
  mortarMat.userData.archMat = archMat;
  roofMat.userData.meshes = [];
  for (const seg of WALL_SEGMENTS) buildWallSegment(set, seg, mortarMat);
  for (const t of TOWERS) buildTower(set, t, mortarMat, roofMat);
  buildPaving(set, INNER_PATH, 2.6, 0.7, 0.95);
  buildPaving(set, OUTER_PATH.slice(0, 7), 2.2, 0.74, 0.9);
  const group = new THREE.Group();
  group.name = 'masonry';
  const stones = set.build(stoneMat, chamfer);
  group.add(stones, ...mortarMat.userData.meshes, ...roofMat.userData.meshes);
  return { group, stones, count: set.mats.length };
}
