// Accessoires : torches, étendards des offres, balises des quatre sites,
// table de correspondance, lanternes de la feuille de route.

import * as THREE from 'three';
import { GATE, WALL, PALETTE } from '../config.js';
import { MILESTONES, OFFERS } from '../content.js';
import { rng } from '../core/math.js';
import { BANNERS_X, BEACONS, INNER_PATH, LEDGER, OUTER_PATH, pathPoint, terrainHeight } from './layout.js';
import { bannerTexture, glowTexture, ledgerTexture } from './textures.js';

const AMBER = new THREE.Color(PALETTE.clear);
const ICE = new THREE.Color(PALETTE.masked);

function glowSprite(color, size, intensity = 1) {
  const m = new THREE.SpriteMaterial({
    map: glowTexture(),
    color: color.clone().multiplyScalar(intensity),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    fog: true,
  });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}

const iron = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.6, metalness: 0.4 });
const wood = new THREE.MeshStandardMaterial({ color: 0x3b2b20, roughness: 0.9 });

export function buildProps(quality) {
  const group = new THREE.Group();
  group.name = 'props';
  const anchors = {};
  const updaters = [];
  const lights = {};

  // ---------- Torches de part et d'autre de la porte, côté intérieur ----------
  const torches = [];
  for (const side of [-1, 1]) {
    const x = side * (GATE.halfWidth + 1.55);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.7, 0.5), iron);
    bracket.position.set(x, 3.5, WALL.thickness / 2 + 0.25);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.1, 0.3, 8), iron);
    cup.position.set(x, 3.95, WALL.thickness / 2 + 0.48);
    const flame = glowSprite(AMBER, 1.1, 2.6);
    flame.position.set(x, 4.35, WALL.thickness / 2 + 0.5);
    const halo = glowSprite(AMBER, 5.5, 0.55);
    halo.position.copy(flame.position);
    group.add(bracket, cup, flame, halo);
    torches.push({ flame, halo, seed: side * 3.1 });
  }
  const torchLight = new THREE.PointLight(PALETTE.clear, 14, 24, 2);
  torchLight.position.set(0, 4.2, 3.4);
  group.add(torchLight);
  lights.torch = torchLight;
  updaters.push((t) => {
    const f = 0.82 + 0.12 * Math.sin(t * 11.3) + 0.08 * Math.sin(t * 23.1 + 1.3);
    torchLight.intensity = 14 * f;
    torches.forEach((tc, i) => {
      const g = 0.85 + 0.15 * Math.sin(t * (12 + i) + tc.seed) * Math.sin(t * 7.7 + i);
      tc.flame.scale.set(1.0 * g, 1.25 * g, 1);
      tc.halo.material.opacity = 0.75 + 0.25 * g;
    });
  });

  // Lumière glacée de la poterne (suit maskAmt).
  const gateLight = new THREE.PointLight(PALETTE.masked, 0, 26, 2);
  gateLight.position.set(0, 2.3, -1.6);
  group.add(gateLight);
  lights.gate = gateLight;

  // ---------- Étendards des trois offres, face extérieure ----------
  const bannerUniforms = { uTime: { value: 0 } };
  anchors.offers = [];
  OFFERS.forEach((offer, i) => {
    const tex = bannerTexture(offer);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      roughness: 0.92,
      side: THREE.DoubleSide,
      alphaTest: 0.5,
    });
    const L = 7.6;
    const Wd = 3.3;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = bannerUniforms.uTime;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
          float v = (${(L / 2).toFixed(2)} - position.y) / ${L.toFixed(2)};
          transformed.z += (sin(uTime * 1.3 + position.y * 0.8 + ${i}.0 * 1.7) * 0.22 + sin(uTime * 2.6 + position.x * 1.9 + position.y) * 0.06) * v;
          transformed.x += sin(uTime * 0.9 + ${i}.0) * 0.08 * v * v;`,
      );
    };
    mat.customProgramCacheKey = () => `banner-${i}`;
    const geo = new THREE.PlaneGeometry(Wd, L, 6, 24);
    const m = new THREE.Mesh(geo, mat);
    const x = BANNERS_X[BANNERS_X.length - 1 - i]; // lu de gauche à droite depuis le dehors
    m.position.set(x, WALL.height - 0.4 - L / 2, -WALL.thickness / 2 - 0.32);
    m.rotation.y = Math.PI;
    m.castShadow = false;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, Wd + 0.8, 6), iron);
    pole.rotation.z = Math.PI / 2;
    pole.position.set(x, WALL.height - 0.36, -WALL.thickness / 2 - 0.32);
    group.add(m, pole);
    anchors.offers.push(new THREE.Vector3(x, WALL.height - 0.4 - L + 0.2, -WALL.thickness / 2 - 0.5));
  });
  updaters.push((t) => {
    bannerUniforms.uTime.value = t;
  });

  // ---------- Balises des quatre sites ----------
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3c, roughness: 0.85, flatShading: true });
  const beamUniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color(0xdfe9ff) } };
  const beamMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float fade = pow(1.0 - vUv.y, 2.2);
        float shimmer = 0.8 + 0.2 * sin(vUv.y * 40.0 - uTime * 2.0);
        float edge = 1.0 - abs(vUv.x - 0.5) * 2.0;
        gl_FragColor = vec4(uColor * 0.9, fade * shimmer * 0.16 * (0.4 + 0.6 * edge));
      }
    `,
  });
  anchors.beacons = [];
  BEACONS.forEach((b) => {
    const base = terrainHeight(b.x, b.z);
    const hgt = 28;
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.4, hgt, 4, 1), beaconMat);
    ob.position.set(b.x, base + hgt / 2 - 1, b.z);
    ob.rotation.y = Math.PI / 4;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.5, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfe9ff).multiplyScalar(3) }),
    );
    const top = base + hgt + 1.4;
    crystal.position.set(b.x, top, b.z);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.2, 160, 16, 1, true), beamMat);
    beam.position.set(b.x, top + 80, b.z);
    const halo = glowSprite(new THREE.Color(0xdfe9ff), 22, 1.2);
    halo.position.set(b.x, top, b.z);
    group.add(ob, crystal, beam, halo);
    anchors.beacons.push(new THREE.Vector3(b.x, top, b.z));
    updaters.push((t) => {
      crystal.rotation.y = t * 0.4;
    });
  });
  updaters.push((t) => {
    beamUniforms.uTime.value = t;
  });

  // ---------- Table de correspondance ----------
  const table = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.3), wood);
  top.position.y = 1.02;
  table.add(top);
  for (const [lx, lz] of [
    [-1.15, -0.52],
    [1.15, -0.52],
    [-1.15, 0.52],
    [1.15, 0.52],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), wood);
    leg.position.set(lx, 0.5, lz);
    table.add(leg);
  }
  const ledgerTex = ledgerTexture();
  const pageMat = new THREE.MeshStandardMaterial({
    map: ledgerTex,
    emissiveMap: ledgerTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.18,
    roughness: 0.95,
  });
  // Registre ouvert : deux pages légèrement relevées vers la reliure.
  const book = new THREE.Group();
  const pageGeo = (left) => {
    const g = new THREE.PlaneGeometry(1.0, 0.78, 8, 1);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i);
      const x = p.getX(i);
      // Courbure de la page (bombée vers la reliure).
      const k = left ? 1 - u : u;
      p.setZ(i, Math.sin(Math.min(1, (1 - k) * 1.4) * Math.PI * 0.5) * 0.05);
      uv.setX(i, left ? u * 0.5 : 0.5 + u * 0.5);
      p.setX(i, x + (left ? -0.5 : 0.5));
    }
    g.computeVertexNormals();
    g.rotateX(-Math.PI / 2);
    return g;
  };
  const cover = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.04, 0.86), new THREE.MeshStandardMaterial({ color: 0x4a2a20, roughness: 0.8 }));
  cover.position.y = 1.1;
  book.add(cover);
  for (const left of [true, false]) {
    const page = new THREE.Mesh(pageGeo(left), pageMat);
    page.position.y = 1.125;
    book.add(page);
  }
  book.rotation.y = -0.12;
  book.position.x = -0.15;
  table.add(book);
  // Lanterne posée sur la table.
  const lantern = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.32, 0.22),
    new THREE.MeshBasicMaterial({ color: AMBER.clone().multiplyScalar(1.3) }),
  );
  lantern.position.set(1.12, 1.25, -0.46);
  const lanternGlow = glowSprite(AMBER, 1.6, 0.6);
  lanternGlow.position.copy(lantern.position);
  table.add(lantern, lanternGlow);
  table.position.set(LEDGER.x, terrainHeight(LEDGER.x, LEDGER.z), LEDGER.z);
  table.rotation.y = LEDGER.rot;
  table.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  group.add(table);
  if (quality.extraLights) {
    const ll = new THREE.PointLight(PALETTE.clear, 2.2, 7, 2);
    ll.position.set(1.12, 1.7, -0.46);
    table.add(ll);
  }
  table.updateMatrixWorld(true);
  anchors.ledger = new THREE.Vector3(-0.2, 1.2, 0).applyMatrix4(table.matrixWorld);

  // ---------- Lanternes des jalons, sur le chemin extérieur ----------
  anchors.milestones = [];
  const stops = [0.11, 0.19, 0.275, 0.365, 0.465];
  const r = rng(31);
  MILESTONES.forEach((m, i) => {
    const p = pathPoint(OUTER_PATH, stops[i]);
    const side = i % 2 ? 1 : -1;
    const px = -p.dz * side * 3.0;
    const pz = p.dx * side * 3.0;
    const x = p.x + px;
    const z = p.z + pz;
    const y0 = terrainHeight(x, z);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), wood);
    post.position.set(x, y0 + 1.4, z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), iron);
    arm.position.set(x - px * 0.16, y0 + 2.7, z - pz * 0.16);
    arm.rotation.y = Math.atan2(-pz, px) || 0;
    const lit = i === 0;
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.46, 0.34),
      new THREE.MeshBasicMaterial({ color: lit ? AMBER.clone().multiplyScalar(3) : new THREE.Color(0x26324a) }),
    );
    const lx = x - px * 0.3;
    const lz = z - pz * 0.3;
    lamp.position.set(lx, y0 + 2.4, lz);
    const glow = glowSprite(lit ? AMBER : ICE, lit ? 2.8 : 1.2, lit ? 1.0 : 0.3);
    glow.position.copy(lamp.position);
    post.castShadow = true;
    group.add(post, arm, lamp, glow);
    anchors.milestones.push(new THREE.Vector3(lx, y0 + 2.75 + (i % 2) * 0.9, lz));
    if (lit) {
      updaters.push((t) => {
        glow.material.opacity = 0.85 + 0.15 * Math.sin(t * 3.1 + r());
      });
    }
  });

  // ---------- Lueurs du village le long de la rue ----------
  for (let i = 0; i < 6; i++) {
    const p = pathPoint(INNER_PATH, 0.18 + i * 0.15);
    const side = i % 2 ? 1 : -1;
    const x = p.x + side * 2.2;
    const z = p.z;
    const g = glowSprite(AMBER, 2.4, 0.9);
    g.position.set(x, terrainHeight(x, z) + 2.2, z);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), wood);
    post.position.set(x, terrainHeight(x, z) + 1.1, z);
    group.add(g, post);
  }

  return {
    group,
    anchors,
    lights,
    update(t) {
      for (const u of updaters) u(t);
    },
  };
}
