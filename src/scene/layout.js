// Plan du monde. Le mur suit l'axe X ; l'intérieur (votre côté) est en z > 0,
// le dehors (les assistants IA) en z < 0. La poterne est en (0, 0, 0).

import { GATE, WALL } from '../config.js';
import { clamp, distToPolyline, fbm, lerp, rng, smoothstep } from '../core/math.js';

// Segments de muraille, listés de gauche à droite vue de l'intérieur.
export const WALL_SEGMENTS = [
  { a: [-112, 36], b: [-40, 0] },
  { a: [-40, 0], b: [40, 0], gate: true },
  { a: [40, 0], b: [112, 36] },
];
export const WALL_LINE = [
  [-112, 36],
  [-40, 0],
  [40, 0],
  [112, 36],
];

export const TOWERS = [
  { x: -40, z: 0, r: 5.6, h: 21, roof: true },
  { x: 40, z: 0, r: 5.6, h: 21, roof: true },
  { x: -112, z: 36, r: 4.6, h: 18, roof: false },
  { x: 112, z: 36, r: 4.6, h: 18, roof: false },
];

// Chemin intérieur : du village à la porte.
export const INNER_PATH = [
  [0, 2.2],
  [0.4, 9],
  [-0.8, 17],
  [0.2, 25],
  [0, 32],
];

// Chemin extérieur : de la porte vers l'aube. Les jalons de la feuille de
// route sont posés dessus.
export const OUTER_PATH = [
  [0, -2.2],
  [0.6, -9],
  [2.6, -18],
  [5.6, -30],
  [7.4, -44],
  [6.8, -58],
  [9.6, -72],
  [14, -88],
  [17, -104],
];
// Vallée qui prolonge le chemin jusqu'à l'horizon (relief adouci).
const VALLEY = [...OUTER_PATH, [20, -170], [12, -260], [0, -420]];

export const VILLAGE_CENTER = [0, 30];

// Les quatre sites, sur les collines du dehors.
export const BEACONS = [
  { name: 'ChatGPT', x: -86, z: -150 },
  { name: 'Claude', x: -34, z: -186 },
  { name: 'Gemini', x: 30, z: -182 },
  { name: 'Le Chat', x: 84, z: -146 },
];

const LEDGER_X = -6.6;
const LEDGER_Z = 6.6;
export const LEDGER = { x: LEDGER_X, z: LEDGER_Z, rot: 0.42 };

export const BANNERS_X = [-11, 0, 11];

// ---------- Relief ----------

function rawHeight(x, z) {
  let h = (fbm(x * 0.011 + 3.1, z * 0.011 - 7.4) - 0.5) * 7;
  const dValley = distToPolyline(x, z, VALLEY);
  const valley = smoothstep(7, 46, dValley);
  const out = smoothstep(20, 170, -z);
  h += out * (4 + valley * (6 + fbm(x * 0.017 + 11, z * 0.017 + 4) * 34));
  const inn = smoothstep(70, 230, z);
  h += inn * fbm(x * 0.013 - 5, z * 0.013 + 2) * 44;
  const side = smoothstep(120, 280, Math.abs(x));
  h += side * fbm(x * 0.02, z * 0.02 + 9) * 34;
  return h;
}

export function terrainHeight(x, z) {
  let h = rawHeight(x, z);
  // Plat au pied du mur.
  const dWall = distToPolyline(x, z, WALL_LINE);
  const nearWall = 1 - smoothstep(6, 28, dWall);
  // Plat (mais pas tout à fait) dans le village.
  const dv = Math.hypot((x - VILLAGE_CENTER[0]) * 0.8, z - VILLAGE_CENTER[1]);
  const village = 1 - smoothstep(30, 52, dv);
  // Les chemins.
  const dIn = distToPolyline(x, z, INNER_PATH);
  const pathIn = 1 - smoothstep(2.5, 10, dIn);
  const flat = Math.max(nearWall, village * 0.85, pathIn);
  h = lerp(h, h * 0.08, flat);
  if (dWall < 7) h = lerp(0, h, smoothstep(3, 7, dWall));
  return h;
}

// Position (x, z) et direction le long d'un chemin, t de 0 à 1 (par longueur).
export function pathPoint(path, t) {
  const lens = [];
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const l = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]);
    lens.push(l);
    total += l;
  }
  let d = clamp(t, 0, 1) * total;
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const f = lens[i] ? clamp(d / lens[i], 0, 1) : 0;
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      return { x: lerp(ax, bx, f), z: lerp(az, bz, f), dx: (bx - ax) / lens[i], dz: (bz - az) / lens[i] };
    }
    d -= lens[i];
  }
  return { x: path[0][0], z: path[0][1], dx: 0, dz: -1 };
}

// Maisons du village : positions déterministes, de part et d'autre de la rue
// qui mène à la porte. Les points de vue de la caméra restent dégagés.
const KEEP_CLEAR = [
  [14, 42, 8],
  [-9, 20, 6],
  [LEDGER_X, LEDGER_Z, 6],
];
export function villageHouses() {
  const r = rng(7);
  const houses = [];
  let tries = 0;
  while (houses.length < 14 && tries < 800) {
    tries++;
    const x = r.range(-42, 42);
    const z = r.range(15, 46);
    if (Math.abs(x) < 7) continue;
    if (KEEP_CLEAR.some(([cx, cz, rad]) => Math.hypot(cx - x, cz - z) < rad)) continue;
    if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < 9)) continue;
    const w = r.range(4.2, 6.2);
    const dpt = r.range(3.6, 4.8);
    const ht = r.range(3, 4.2);
    // Façade tournée vers la rue.
    const rot = (x < 0 ? Math.PI / 2 : -Math.PI / 2) + r.range(-0.3, 0.3);
    houses.push({ x, z, w, d: dpt, h: ht, rot, y: terrainHeight(x, z) });
  }
  return houses;
}

export const GATE_CENTER_Y = GATE.spring * 0.75;
export const WALL_TOP = WALL.height;
