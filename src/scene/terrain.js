// Sol, arbres et village.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { distToPolyline, rng, smoothstep } from '../core/math.js';
import { INNER_PATH, OUTER_PATH, WALL_LINE, BEACONS, terrainHeight, villageHouses } from './layout.js';

export function buildTerrain(quality) {
  const size = 900;
  const seg = quality.terrainSegments;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -70);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grassA = new THREE.Color(0x26352f);
  const grassB = new THREE.Color(0x34402f);
  const rock = new THREE.Color(0x4b505b);
  const dirt = new THREE.Color(0x4f4840);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const e = 1.6;
    const slope = Math.abs(terrainHeight(x + e, z) - h) + Math.abs(terrainHeight(x, z + e) - h);
    c.copy(grassA).lerp(grassB, smoothstep(-2, 14, h) * 0.8);
    c.lerp(rock, smoothstep(0.9, 2.6, slope));
    const dp = Math.min(distToPolyline(x, z, INNER_PATH), distToPolyline(x, z, OUTER_PATH));
    c.lerp(dirt, (1 - smoothstep(1.4, 4.5, dp)) * 0.85);
    const dw = distToPolyline(x, z, WALL_LINE);
    c.lerp(dirt, (1 - smoothstep(2, 6, dw)) * 0.5);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

function pineGeometry() {
  const parts = [];
  const foliage = new THREE.Color(0x1d3a33);
  const trunkC = new THREE.Color(0x3a2c22);
  const tint = (g, col) => {
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  };
  const trunk = new THREE.CylinderGeometry(0.14, 0.2, 1.4, 5);
  trunk.translate(0, 0.7, 0);
  parts.push(tint(trunk.toNonIndexed(), trunkC));
  const tiers = [
    [1.5, 2.4, 1.6],
    [1.15, 2.1, 2.9],
    [0.78, 1.8, 4.1],
  ];
  tiers.forEach(([r, h, y], i) => {
    const g = new THREE.ConeGeometry(r, h, 7, 1);
    g.rotateY(i * 0.6);
    g.translate(0, y, 0);
    parts.push(tint(g.toNonIndexed(), foliage.clone().multiplyScalar(1 + i * 0.12)));
  });
  return mergeGeometries(parts);
}

export function buildTrees(quality) {
  const r = rng(23);
  const geo = pineGeometry();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  const max = quality.trees;
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  const d = new THREE.Object3D();
  const col = new THREE.Color();
  let n = 0;
  let tries = 0;
  while (n < max && tries < max * 30) {
    tries++;
    // Densité plus forte en bosquets (bruit) et loin du mur.
    const x = r.range(-260, 260);
    const z = r.range(-330, 170);
    const dw = distToPolyline(x, z, WALL_LINE);
    if (dw < 16) continue;
    if (distToPolyline(x, z, OUTER_PATH) < 9) continue;
    if (distToPolyline(x, z, INNER_PATH) < 8) continue;
    if (z > 8 && z < 54 && Math.abs(x) < 50) continue; // village
    if (BEACONS.some((b) => Math.hypot(b.x - x, b.z - z) < 12)) continue;
    // Corridor du flux de données et des points de vue.
    if (z < 0 && z > -60 && Math.abs(x) < 16) continue;
    const cluster = smoothstep(0.42, 0.62, (Math.sin(x * 0.045) * Math.cos(z * 0.05 + 1.3) + 1) / 2 + r.range(-0.2, 0.2));
    if (r() > cluster * 0.9 + 0.05) continue;
    const s = r.range(1.6, 3.4) * (1 + smoothstep(60, 220, Math.hypot(x, z)) * 0.6);
    d.position.set(x, terrainHeight(x, z) - 0.2, z);
    d.rotation.set(r.range(-0.05, 0.05), r() * Math.PI * 2, r.range(-0.05, 0.05));
    d.scale.set(s, s * r.range(0.9, 1.35), s);
    d.updateMatrix();
    mesh.setMatrixAt(n, d.matrix);
    col.setHSL(0.42 + r.range(-0.05, 0.05), 0.25, 0.3 + r.range(-0.08, 0.1));
    mesh.setColorAt(n, col.multiplyScalar(2.4));
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = quality.shadows;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  mesh.name = 'trees';
  return mesh;
}

// Village : maisons aux fenêtres allumées, d'où partent les données.
export function buildVillage() {
  const houses = villageHouses();
  const body = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xa49a8a, roughness: 0.95 }),
    houses.length,
  );
  const roofGeo = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0);
    s.lineTo(0.5, 0);
    s.lineTo(0, 1);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    g.translate(0, 0, -0.5);
    return g;
  })();
  const roofs = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ color: 0x3b3f52, roughness: 0.8, flatShading: true }), houses.length);
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb35c).multiplyScalar(2.2), toneMapped: true });
  const windowsMax = houses.length * 4;
  const wins = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), winMat, windowsMax);
  const d = new THREE.Object3D();
  const r = rng(5);
  const col = new THREE.Color();
  let wn = 0;
  const sources = [];
  houses.forEach((h, i) => {
    d.position.set(h.x, h.y + h.h / 2 - 0.3, h.z);
    d.rotation.set(0, h.rot, 0);
    d.scale.set(h.w, h.h + 0.6, h.d);
    d.updateMatrix();
    body.setMatrixAt(i, d.matrix);
    col.setHSL(0.09 + r.range(-0.03, 0.03), 0.12, 0.55 + r.range(-0.1, 0.06));
    body.setColorAt(i, col);
    d.position.set(h.x, h.y + h.h - 0.02, h.z);
    d.scale.set(h.d + 0.7, h.d * 0.38 + 1.1, h.w + 0.5);
    d.rotation.set(0, h.rot + Math.PI / 2, 0);
    d.updateMatrix();
    roofs.setMatrixAt(i, d.matrix);
    // Fenêtres sur la façade qui regarde la rue (axe +z local tourné).
    const fx = Math.sin(h.rot);
    const fz = Math.cos(h.rot);
    const tx = Math.cos(h.rot);
    const tz = -Math.sin(h.rot);
    const nWin = r() < 0.5 ? 2 : 3;
    for (let k = 0; k < nWin; k++) {
      if (r() < 0.2) continue;
      const o = (k / (nWin - 1 || 1) - 0.5) * (h.w * 0.6);
      const wx = h.x + fx * (h.d / 2 + 0.02) + tx * o;
      const wz = h.z + fz * (h.d / 2 + 0.02) + tz * o;
      d.position.set(wx, h.y + h.h * 0.55, wz);
      d.rotation.set(0, h.rot, 0);
      d.scale.set(0.62, 0.8, 1);
      d.updateMatrix();
      wins.setMatrixAt(wn, d.matrix);
      col.setRGB(1, 1, 1).multiplyScalar(r.range(0.55, 1.15));
      wins.setColorAt(wn, col);
      wn++;
      sources.push(new THREE.Vector3(wx, h.y + h.h * 0.55, wz));
    }
  });
  wins.count = wn;
  [body, roofs, wins].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  });
  body.castShadow = roofs.castShadow = true;
  body.receiveShadow = roofs.receiveShadow = true;
  const group = new THREE.Group();
  group.name = 'village';
  group.add(body, roofs, wins);
  return { group, sources, houses };
}
