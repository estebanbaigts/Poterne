// Le bureau de Thomas : pièce, grande fenêtre sur la ville, bureau,
// ordinateur portable (couvercle animé, écran en texture canvas), lampe,
// dossiers confidentiels, étagère.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FONTS } from '../scene/textures.js';
import { rng } from '../core/math.js';

export const ROOM = {
  windowZ: -1.6,
  win: { x0: -1.6, x1: 1.6, y0: 0.55, y1: 2.5 },
  deskTop: 0.74,
  laptop: { x: 0, z: -0.6, w: 0.31, d: 0.215, h: 0.016 },
};

function canvasTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const r = rng(9);
  for (let i = 0; i < 8; i++) {
    const shade = 40 + r() * 16;
    ctx.fillStyle = `rgb(${shade + 22}, ${shade + 8}, ${shade - 6})`;
    ctx.fillRect(0, i * 64, 512, 64);
    for (let k = 0; k < 40; k++) {
      ctx.strokeStyle = `rgba(20, 10, 4, ${0.05 + r() * 0.08})`;
      ctx.beginPath();
      const y = i * 64 + r() * 64;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + r() * 6 - 3, 340, y + r() * 6 - 3, 512, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, i * 64, 512, 2);
    ctx.fillRect(((i * 137) % 400) + 40, i * 64, 2, 64);
  }
  const t = canvasTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function keyboardTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 360;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c3c6cd';
  ctx.fillRect(0, 0, 512, 360);
  ctx.fillStyle = '#16171b';
  ctx.fillRect(28, 18, 456, 190);
  const rows = [14, 14, 13, 12, 11];
  rows.forEach((n, row) => {
    const kw = 456 / 14.5;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = '#2a2c32';
      const x = 32 + i * kw + (14 - n) * kw * 0.5;
      ctx.fillRect(x, 22 + row * 37, kw - 4, 32);
    }
  });
  ctx.fillStyle = '#2a2c32';
  ctx.fillRect(170, 22 + 5 * 37 - 37 + 37, 180, 0);
  ctx.fillStyle = '#b4b7bf';
  ctx.fillRect(176, 228, 160, 112);
  return canvasTex(c);
}

function folderTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 680;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8b97a';
  ctx.fillRect(0, 0, 512, 680);
  ctx.fillStyle = 'rgba(120, 80, 30, 0.12)';
  for (let i = 0; i < 680; i += 4) ctx.fillRect(0, i, 512, 1);
  ctx.fillStyle = '#5a4126';
  ctx.font = `500 34px ${FONTS.body}`;
  ctx.fillText('Dossier client', 48, 110);
  ctx.font = `italic 400 44px ${FONTS.display}`;
  ctx.fillText('M. Lefèvre', 48, 170);
  ctx.save();
  ctx.translate(256, 420);
  ctx.rotate(-0.22);
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 8;
  ctx.strokeRect(-200, -52, 400, 104);
  ctx.fillStyle = '#c0392b';
  ctx.font = `700 64px ${FONTS.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CONFIDENTIEL', 0, 4);
  ctx.restore();
  return canvasTex(c);
}

// Fusionne les maillages fixes qui partagent un matériau : beaucoup moins
// d'appels de dessin. Les objets de "keep" (ordinateur animé) restent à part.
function mergeStatic(group, keep) {
  const byMat = new Map();
  for (const child of [...group.children]) {
    if (keep.has(child) || !child.isMesh || child.isInstancedMesh || Array.isArray(child.material) || child.material.transparent) continue;
    child.updateMatrix();
    const g = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) continue;
    g.applyMatrix4(child.matrix);
    const key = child.material.uuid;
    if (!byMat.has(key)) byMat.set(key, { mat: child.material, geos: [], cast: false, receive: false });
    const e = byMat.get(key);
    e.geos.push(g);
    e.cast ||= child.castShadow;
    e.receive ||= child.receiveShadow;
    group.remove(child);
  }
  for (const { mat, geos, cast, receive } of byMat.values()) {
    const merged = new THREE.Mesh(mergeGeometries(geos), mat);
    merged.castShadow = cast;
    merged.receiveShadow = receive;
    group.add(merged);
  }
}

export function buildOffice(quality) {
  const group = new THREE.Group();
  group.name = 'office';
  const { win, windowZ } = ROOM;

  const wall = new THREE.MeshStandardMaterial({ color: 0x343a48, roughness: 0.95 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 1 });
  const wood = woodTexture();
  wood.repeat.set(2.2, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.4), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.75 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0.6);
  floor.receiveShadow = true;
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.4), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 2.8, 0.6);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.8), wall);
  left.rotation.y = Math.PI / 2;
  left.position.set(-3.2, 1.4, 0.6);
  const right = left.clone();
  right.rotation.y = -Math.PI / 2;
  right.position.x = 3.2;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.8), wall);
  back.rotation.y = Math.PI;
  back.position.set(0, 1.4, 2.8);
  // Mur de la fenêtre, côté intérieur, percé.
  const shape = new THREE.Shape();
  shape.moveTo(-3.2, 0);
  shape.lineTo(3.2, 0);
  shape.lineTo(3.2, 2.8);
  shape.lineTo(-3.2, 2.8);
  shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(win.x0, win.y0);
  hole.lineTo(win.x0, win.y1);
  hole.lineTo(win.x1, win.y1);
  hole.lineTo(win.x1, win.y0);
  hole.closePath();
  shape.holes.push(hole);
  const front = new THREE.Mesh(new THREE.ShapeGeometry(shape), wall);
  front.position.z = windowZ;
  [floor, ceiling, left, right, back, front].forEach((m) => (m.receiveShadow = true));
  group.add(floor, ceiling, left, right, back, front);

  // Embrasure, cadre, meneaux et vitre.
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1c1f26, roughness: 0.6, metalness: 0.3 });
  const depth = 0.22;
  const box = (w, h, d, x, y, z, m = frameMat) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
    return b;
  };
  const sill = new THREE.MeshStandardMaterial({ color: 0xcfc8bb, roughness: 0.7 });
  box(win.x1 - win.x0 + 0.2, 0.05, depth + 0.12, 0, win.y0 - 0.025, windowZ - depth / 2 + 0.06, sill);
  box(win.x1 - win.x0, 0.04, depth, 0, win.y1 + 0.02, windowZ - depth / 2, wall);
  box(0.04, win.y1 - win.y0, depth, win.x0 - 0.02, (win.y0 + win.y1) / 2, windowZ - depth / 2, wall);
  box(0.04, win.y1 - win.y0, depth, win.x1 + 0.02, (win.y0 + win.y1) / 2, windowZ - depth / 2, wall);
  const fz = windowZ - depth + 0.03;
  for (const x of [win.x0 + 0.025, -0.535, 0.535, win.x1 - 0.025]) box(0.05, win.y1 - win.y0, 0.06, x, (win.y0 + win.y1) / 2, fz);
  box(win.x1 - win.x0, 0.05, 0.06, 0, 2.06, fz);
  box(win.x1 - win.x0, 0.05, 0.06, 0, win.y0 + 0.025, fz);
  box(win.x1 - win.x0, 0.05, 0.06, 0, win.y1 - 0.025, fz);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(win.x1 - win.x0, win.y1 - win.y0),
    new THREE.MeshStandardMaterial({ color: 0x8fb0d0, transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0.6, depthWrite: false }),
  );
  glass.position.set(0, (win.y0 + win.y1) / 2, fz - 0.01);
  group.add(glass);

  // ---------- Bureau ----------
  const deskWood = new THREE.MeshStandardMaterial({ map: wood.clone(), color: 0xb8926c, roughness: 0.6 });
  deskWood.map.repeat.set(1.4, 0.7);
  const deskTop = box(1.5, 0.035, 0.75, 0, ROOM.deskTop - 0.0175, -0.675, deskWood);
  deskTop.castShadow = true;
  const metal = new THREE.MeshStandardMaterial({ color: 0x23252b, roughness: 0.5, metalness: 0.5 });
  for (const sx of [-0.7, 0.7]) {
    box(0.04, ROOM.deskTop - 0.035, 0.04, sx, (ROOM.deskTop - 0.035) / 2, -0.35, metal);
    box(0.04, ROOM.deskTop - 0.035, 0.04, sx, (ROOM.deskTop - 0.035) / 2, -1.0, metal);
    box(0.04, 0.04, 0.65, sx, 0.08, -0.675, metal);
  }

  // ---------- Chaise ----------
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x1f2229, roughness: 0.8 });
  box(0.5, 0.07, 0.48, 0, 0.46, 0.12, chairMat);
  const backrest = box(0.48, 0.58, 0.06, 0, 0.84, 0.38, chairMat);
  backrest.rotation.x = 0.12;
  box(0.05, 0.4, 0.05, 0, 0.22, 0.14, metal);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = box(0.3, 0.03, 0.04, Math.cos(a) * 0.15, 0.04, 0.14 + Math.sin(a) * 0.15, metal);
    leg.rotation.y = -a;
  }

  // ---------- Ordinateur portable ----------
  const L = ROOM.laptop;
  const alu = new THREE.MeshStandardMaterial({ color: 0x7d818b, roughness: 0.55, metalness: 0.25 });
  const laptop = new THREE.Group();
  laptop.position.set(L.x, ROOM.deskTop, L.z);
  const base = new THREE.Mesh(new THREE.BoxGeometry(L.w, L.h, L.d), alu);
  base.position.y = L.h / 2;
  base.castShadow = true;
  const kb = new THREE.Mesh(new THREE.PlaneGeometry(L.w - 0.006, L.d - 0.006), new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.6 }));
  kb.rotation.x = -Math.PI / 2;
  kb.position.y = L.h + 0.0005;
  laptop.add(base, kb);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, L.h, -L.d / 2 + 0.004);
  const lidH = 0.205;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(L.w, lidH, 0.007), alu);
  lid.position.set(0, lidH / 2, -0.0035);
  lid.castShadow = true;
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(L.w - 0.004, lidH - 0.004), new THREE.MeshStandardMaterial({ color: 0x0d0e11, roughness: 0.3 }));
  bezel.position.set(0, lidH / 2, 0.0002);
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.288, 0.18), screenMat);
  screen.position.set(0, lidH / 2 + 0.004, 0.0006);
  lidPivot.add(lid, bezel, screen);
  laptop.add(lidPivot);
  group.add(laptop);
  const screenLight = new THREE.PointLight(0xcfe0ff, 0, 2.6, 2);
  screenLight.position.set(0, 0.95, -0.45);
  group.add(screenLight);

  // ---------- Lampe de bureau ----------
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.45, metalness: 0.5 });
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 20), lampMat);
  lampBase.position.set(0.6, ROOM.deskTop + 0.01, -0.88);
  const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 8), lampMat);
  arm1.position.set(0.58, ROOM.deskTop + 0.21, -0.86);
  arm1.rotation.z = 0.12;
  const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8), lampMat);
  arm2.position.set(0.47, ROOM.deskTop + 0.43, -0.82);
  arm2.rotation.z = 1.1;
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.13, 20, 1, true), lampMat);
  shade.position.set(0.36, ROOM.deskTop + 0.47, -0.8);
  shade.rotation.z = 0.5;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc98a).multiplyScalar(3) }));
  bulb.position.set(0.34, ROOM.deskTop + 0.43, -0.79);
  group.add(lampBase, arm1, arm2, shade, bulb);
  const lamp = new THREE.SpotLight(0xffc27a, 2.2, 3.2, 0.8, 0.7, 2);
  lamp.position.copy(bulb.position);
  lamp.target.position.set(-0.15, ROOM.deskTop, -0.62);
  lamp.castShadow = quality.shadows;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.0008;
  lamp.shadow.camera.near = 0.05;
  lamp.shadow.camera.far = 3.5;
  group.add(lamp, lamp.target);

  // ---------- Dossiers confidentiels, mug, téléphone ----------
  const folderTex = folderTexture();
  const manila = new THREE.MeshStandardMaterial({ color: 0xcfae70, roughness: 0.85 });
  const topMat = new THREE.MeshStandardMaterial({ map: folderTex, roughness: 0.85 });
  const r = rng(4);
  for (let i = 0; i < 3; i++) {
    const mats = [manila, manila, i === 2 ? topMat : manila, manila, manila, manila];
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.012, 0.3), mats);
    f.position.set(-0.46 + r.range(-0.01, 0.01), ROOM.deskTop + 0.006 + i * 0.013, -0.62 + r.range(-0.01, 0.01));
    f.rotation.y = 0.16 + r.range(-0.08, 0.08);
    f.castShadow = true;
    f.receiveShadow = true;
    group.add(f);
  }
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xefe9de, roughness: 0.9 });
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.002, 0.297), paperMat);
  paper.position.set(-0.3, ROOM.deskTop + 0.001, -0.42);
  paper.rotation.y = -0.3;
  paper.receiveShadow = true;
  group.add(paper);
  const mugMat = new THREE.MeshStandardMaterial({ color: 0xe5ddd0, roughness: 0.5 });
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.095, 20), mugMat);
  mug.position.set(0.36, ROOM.deskTop + 0.0475, -0.45);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 8, 16, Math.PI), mugMat);
  handle.position.set(0.4, ROOM.deskTop + 0.05, -0.45);
  handle.rotation.z = -Math.PI / 2;
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.008, 0.155), new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.3 }));
  phone.position.set(0.3, ROOM.deskTop + 0.004, -0.75);
  phone.rotation.y = 0.4;
  [mug, handle, phone].forEach((m) => (m.castShadow = true));
  group.add(mug, handle, phone);

  // ---------- Étagère et plante ----------
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.8 });
  for (let i = 0; i < 4; i++) box(1.6, 0.03, 0.3, -1.6, 0.4 + i * 0.5, 2.62, shelfMat);
  box(0.03, 1.6, 0.3, -2.4, 1.2, 2.62, shelfMat);
  box(0.03, 1.6, 0.3, -0.8, 1.2, 2.62, shelfMat);
  const bookColors = [0x7a3b32, 0x2f4a5c, 0xb08a4a, 0x3f5a3a, 0x6b5b7a, 0xcfc4b0];
  const books = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 60);
  const d = new THREE.Object3D();
  let n = 0;
  for (let s = 0; s < 3; s++) {
    let x = -2.35;
    while (x < -0.9 && n < 60) {
      const w = r.range(0.025, 0.05);
      const h = r.range(0.22, 0.34);
      d.position.set(x + w / 2, 0.415 + s * 0.5 + h / 2, 2.62);
      d.rotation.set(0, 0, r() < 0.08 ? 0.25 : 0);
      d.scale.set(w, h, 0.2);
      d.updateMatrix();
      books.setMatrixAt(n, d.matrix);
      books.setColorAt(n, new THREE.Color(bookColors[n % bookColors.length]).multiplyScalar(r.range(0.6, 1)));
      n++;
      x += w + 0.004 + (r() < 0.1 ? 0.12 : 0);
    }
  }
  books.count = n;
  group.add(books);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.34, 18), new THREE.MeshStandardMaterial({ color: 0x8a5a44, roughness: 0.8 }));
  pot.position.set(-1.25, 0.17, -1.2);
  group.add(pot);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f5a3e, roughness: 0.8, side: THREE.DoubleSide, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.6, 4, 1), leafMat);
    const a = (i / 9) * Math.PI * 2;
    leaf.position.set(-1.25 + Math.cos(a) * 0.08, 0.6, -1.2 + Math.sin(a) * 0.08);
    leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    leaf.scale.set(1, 1 + (i % 3) * 0.3, 0.3);
    group.add(leaf);
  }
  // Lampadaire chaud dans le coin.
  const floorLampGlow = new THREE.PointLight(0xffb070, 3.2, 5.5, 2);
  floorLampGlow.position.set(2.4, 1.6, 2.2);
  const shadeF = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.28, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xf2d9b0, emissive: 0xffb070, emissiveIntensity: 0.9, side: THREE.DoubleSide }));
  shadeF.position.set(2.4, 1.6, 2.2);
  box(0.03, 1.5, 0.03, 2.4, 0.75, 2.2, metal);
  group.add(floorLampGlow, shadeF);
  // Lumière d'appoint douce au plafond.
  const fill = new THREE.PointLight(0xffd2a0, 1.4, 6, 2);
  fill.position.set(0.6, 2.5, 0.9);
  group.add(fill);

  mergeStatic(group, new Set([laptop]));

  return {
    group,
    lidPivot,
    screen,
    screenMat,
    screenLight,
    lamp,
    // Point au centre de l'écran, en coordonnées monde.
    screenCenter(out) {
      return screen.getWorldPosition(out);
    },
    setLid(open) {
      // 0 fermé (rabattu vers l'avant), 1 ouvert (légèrement renversé).
      lidPivot.rotation.x = Math.PI / 2 + (-0.27 - Math.PI / 2) * open;
    },
  };
}
