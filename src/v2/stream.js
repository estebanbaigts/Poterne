// Ce qui sort de l'ordinateur : flux de points et jetons de texte de l'écran
// jusqu'aux serveurs. Sans Poterne : ambre, valeurs en clair, qui
// s'accumulent autour de la tour. Avec : glace, étiquettes seulement ; la
// table de correspondance reste près de l'ordinateur ; la réponse revient
// et redevient claire en arrivant à l'écran.

import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { rng, smoothstep } from '../core/math.js';
import { Token } from '../scene/flow.js';
import { FONTS, glowTexture } from '../scene/textures.js';
import { DOSSIER } from './content.js';
import { SERVER_TOP } from './city.js';

const AMBER = new THREE.Color(PALETTE.clear);
const ICE = new THREE.Color(PALETTE.masked);

const _a = new THREE.Vector3();
function cubic(out, a, b, c, d, t) {
  const it = 1 - t;
  return out
    .copy(a)
    .multiplyScalar(it * it * it)
    .addScaledVector(b, 3 * it * it * t)
    .addScaledVector(c, 3 * it * t * t)
    .addScaledVector(d, t * t * t);
}

function buildParticles(count, seed, color, size) {
  const r = rng(seed);
  const aSeed = new Float32Array(count * 2);
  const aLane = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    aSeed.set([r(), r()], i * 2);
    const a = r() * Math.PI * 2;
    const rad = Math.sqrt(r());
    aLane.set([Math.cos(a) * rad, Math.sin(a) * rad, r() * 2 - 1], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 2));
  geo.setAttribute('aLane', new THREE.BufferAttribute(aLane, 3));
  const uniforms = {
    uS: { value: new THREE.Vector3() },
    uC1: { value: new THREE.Vector3() },
    uC2: { value: new THREE.Vector3() },
    uD: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uWeight: { value: 0 },
    uReverse: { value: 0 },
    uScale: { value: 600 },
    uSize: { value: size },
    uColor: { value: color.clone().multiplyScalar(2.2) },
    uColor2: { value: color.clone().multiplyScalar(2.2) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 aSeed;
      attribute vec3 aLane;
      uniform vec3 uS, uC1, uC2, uD;
      uniform float uTime, uWeight, uReverse, uScale, uSize;
      uniform vec3 uColor, uColor2;
      varying vec3 vC;
      varying float vA;
      vec3 cubicB(vec3 a, vec3 b, vec3 c, vec3 d, float t) {
        float it = 1.0 - t;
        return a * it * it * it + b * 3.0 * it * it * t + c * 3.0 * it * t * t + d * t * t * t;
      }
      void main() {
        float t = fract(aSeed.x + uTime * (0.07 + aSeed.y * 0.05));
        if (uReverse > 0.5) t = 1.0 - t;
        vec3 s = uS + vec3(aLane.x * 0.12, aLane.y * 0.07, 0.0);
        vec3 c1 = uC1 + vec3(aLane.x * 0.25, aLane.y * 0.18, 0.0);
        vec3 c2 = uC2 + aLane * vec3(10.0, 6.0, 8.0);
        vec3 d = uD + aLane * vec3(12.0, 8.0, 12.0);
        vec3 p = cubicB(s, c1, c2, d, t);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tt = uReverse > 0.5 ? 1.0 - t : t;
        vC = mix(uColor, uColor2, smoothstep(0.0, 0.08, t));
        vA = uWeight * smoothstep(0.0, 0.03, tt) * (1.0 - smoothstep(0.9, 1.0, tt)) * smoothstep(0.08, 0.5, -mv.z);
        float grow = mix(1.0, 26.0, smoothstep(0.0, 0.6, t));
        gl_PointSize = clamp(uSize * grow * (0.6 + aSeed.y * 0.8) * uScale / -mv.z, 1.0, 14.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = exp(-d * d * 30.0) + smoothstep(0.5, 0.0, d) * 0.3;
        gl_FragColor = vec4(vC, a * vA);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { points: pts, uniforms };
}

function tableTexture() {
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 600;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(8, 18, 34, 0.9)';
  ctx.fillRect(0, 0, 900, 600);
  ctx.strokeStyle = 'rgba(154, 215, 255, 0.85)';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 888, 588);
  ctx.fillStyle = '#ece6da';
  ctx.font = `italic 400 52px ${FONTS.display}`;
  ctx.fillText('Table de correspondance', 44, 86);
  ctx.fillStyle = '#9ad7ff';
  ctx.font = `600 22px ${FONTS.mono}`;
  ctx.fillText('RESTE SUR CET ORDINATEUR', 46, 128);
  DOSSIER.rows.forEach((row, i) => {
    const y = 200 + i * 80;
    ctx.fillStyle = 'rgba(154, 215, 255, 0.18)';
    ctx.fillRect(44, y + 26, 812, 2);
    ctx.fillStyle = '#ffc27a';
    ctx.font = `italic 400 38px ${FONTS.display}`;
    let label = row.clear;
    while (ctx.measureText(label).width > 460 && label.length > 4) label = label.slice(0, -2);
    if (label !== row.clear) label = label.trimEnd() + '…';
    ctx.fillText(label, 46, y);
    ctx.fillStyle = '#b8e4ff';
    ctx.font = `600 30px ${FONTS.mono}`;
    ctx.fillText(row.mask, 560, y);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildStream(quality) {
  const group = new THREE.Group();
  group.name = 'stream';
  const rows = DOSSIER.rows;
  const nP = quality.name === 'low' ? 900 : 1800;

  const outA = buildParticles(nP, 5, AMBER, 0.012);
  const outB = buildParticles(nP, 6, ICE, 0.012);
  const back = buildParticles(Math.round(nP * 0.4), 8, ICE, 0.01);
  back.uniforms.uReverse.value = 1;
  // Retour : glace au loin, ambre en arrivant à l'écran.
  back.uniforms.uColor.value = AMBER.clone().multiplyScalar(2.2);
  back.uniforms.uColor2.value = ICE.clone().multiplyScalar(2.2);
  group.add(outA.points, outB.points, back.points);

  // Jetons qui voyagent de l'écran aux serveurs.
  const r = rng(12);
  const mk = (kind, i) => {
    const row = rows[i % rows.length];
    const tk = new Token(row, { reverse: kind === 'back' });
    tk.kind = kind;
    tk.phase = (i / 10) % 1;
    tk.lane = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1));
    tk.speed = 0.075 + r() * 0.02;
    tk.sprite.renderOrder = 7;
    group.add(tk.sprite);
    return tk;
  };
  const tokensA = Array.from({ length: 10 }, (_, i) => mk('A', i));
  const tokensB = Array.from({ length: 10 }, (_, i) => mk('B', i));
  const tokensBack = Array.from({ length: 6 }, (_, i) => mk('back', i));

  // Halo de données autour de la tour des serveurs.
  const haloA = rows.concat(rows).map((row, i) => {
    const tk = new Token(row, { reverse: false });
    tk.angle = (i / (rows.length * 2)) * Math.PI * 2;
    tk.rad = 40 + (i % 3) * 12;
    tk.h = -40 + (i % 5) * 14;
    group.add(tk.sprite);
    return tk;
  });
  const haloB = rows.concat(rows).map((row, i) => {
    const tk = new Token(row, { reverse: false });
    tk.angle = (i / (rows.length * 2)) * Math.PI * 2 + 0.3;
    tk.rad = 40 + (i % 3) * 12;
    tk.h = -40 + (i % 5) * 14;
    group.add(tk.sprite);
    return tk;
  });

  // Table de correspondance, posée en l'air à côté de l'ordinateur.
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(0.45, 0.3),
    new THREE.MeshBasicMaterial({ map: tableTexture(), transparent: true, depthWrite: false, toneMapped: false }),
  );
  table.position.set(-0.5, 1.02, -0.6);
  table.rotation.set(-0.28, -0.5, 0, 'YXZ');
  table.renderOrder = 8;
  const tableGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), color: ICE.clone().multiplyScalar(0.8), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
  );
  tableGlow.position.copy(table.position).add(new THREE.Vector3(0, 0, -0.03));
  tableGlow.scale.set(1.1, 0.85, 1);
  group.add(table, tableGlow);

  const S = new THREE.Vector3();
  const C1 = new THREE.Vector3();
  const C2 = new THREE.Vector3();
  const D = SERVER_TOP.clone();
  const tmp = new THREE.Vector3();
  const tmpC2 = new THREE.Vector3();
  const tmpD = new THREE.Vector3();

  function moveToken(tk, t, w, cam, dt, instant, maskFace) {
    const k = (tk.phase + t * tk.speed) % 1;
    const u = tk.kind === 'back' ? 1 - k : k;
    tmpC2.copy(C2).addScaledVector(tk.lane, 6);
    tmpD.copy(D).addScaledVector(tk.lane, 10);
    cubic(tmp, S, C1, tmpC2, tmpD, u);
    tk.sprite.position.copy(tmp);
    // Les jetons grandissent en s'éloignant pour rester lisibles.
    tk.height = 0.03 + Math.pow(u, 1.7) * 11;
    let face = maskFace;
    if (tk.kind === 'back') face = u < 0.035 ? 0 : 1;
    tk.apply(face, dt, instant);
    const fade = smoothstep(0, 0.02, u) * (1 - smoothstep(0.92, 1, u));
    const near = cam ? smoothstep(0.12, 0.3, tmp.distanceTo(cam)) : 1;
    tk.mat.opacity = w * fade * near;
    tk.sprite.visible = tk.mat.opacity > 0.01;
  }

  return {
    group,
    setScale(scale) {
      for (const p of [outA, outB, back]) p.uniforms.uScale.value = scale;
    },
    update({ t, dt, p, screen, cam, instant }) {
      S.copy(screen).add(tmp.set(0, 0, 0.03));
      C1.copy(S).add(tmp.set(0, 0.35, -0.9));
      C2.set(D.x * 0.18, 16, -110);
      const wA = smoothstep(2.25, 2.5, p) * (1 - smoothstep(3.35, 3.55, p));
      const wHaloA = smoothstep(2.55, 2.85, p) * (1 - smoothstep(3.55, 3.8, p));
      const wB = Math.max(smoothstep(5.4, 5.65, p) * (1 - smoothstep(6.35, 6.6, p)), smoothstep(7.4, 7.7, p));
      const wHaloB = smoothstep(5.7, 6.0, p);
      const wBack = smoothstep(6.2, 6.4, p) * (1 - smoothstep(7.1, 7.35, p));
      const wTable = smoothstep(5.3, 5.55, p) * (1 - smoothstep(7.35, 7.6, p));
      for (const [ps, w] of [
        [outA, wA],
        [outB, wB],
        [back, wBack],
      ]) {
        ps.uniforms.uS.value.copy(S);
        ps.uniforms.uC1.value.copy(C1);
        ps.uniforms.uC2.value.copy(C2);
        ps.uniforms.uD.value.copy(D);
        ps.uniforms.uTime.value = t;
        ps.uniforms.uWeight.value = w;
        ps.points.visible = w > 0.001;
      }
      for (const tk of tokensA) moveToken(tk, t, wA, cam, dt, instant, 0);
      for (const tk of tokensB) moveToken(tk, t, wB, cam, dt, instant, 1);
      for (const tk of tokensBack) moveToken(tk, t, wBack, cam, dt, instant, 1);
      const orbit = (list, w, face) =>
        list.forEach((tk, i) => {
          const a = tk.angle + t * 0.05;
          tk.sprite.position.set(D.x + Math.cos(a) * tk.rad, D.y - 30 + tk.h + Math.sin(t * 0.4 + i) * 1.5, D.z + Math.sin(a) * tk.rad);
          tk.height = 5.2;
          tk.apply(face, dt, true);
          tk.mat.opacity = w;
          tk.sprite.visible = w > 0.01;
        });
      orbit(haloA, wHaloA, 0);
      orbit(haloB, wHaloB, 1);
      table.material.opacity = wTable;
      table.visible = wTable > 0.01;
      table.position.y = 1.02 + Math.sin(t * 1.1) * 0.006;
      tableGlow.material.opacity = wTable * 0.7;
      tableGlow.visible = table.visible;
    },
    tableAnchor: table.position,
    serverAnchor: D,
  };
}
