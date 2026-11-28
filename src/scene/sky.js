// Ciel de nuit : dégradé, voie lactée, lune, étoiles, et l'aube qui monte
// à l'horizon du dehors à la dernière étape.

import * as THREE from 'three';
import { rng } from '../core/math.js';

export const MOON_DIR = new THREE.Vector3(-0.68, 0.4, 0.6).normalize();
export const DAWN_DIR = new THREE.Vector3(0.08, 0, -1).normalize();

const NOISE = /* glsl */ `
  float kHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float kNoise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(kHash(i), kHash(i + vec3(1,0,0)), f.x), mix(kHash(i + vec3(0,1,0)), kHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(kHash(i + vec3(0,0,1)), kHash(i + vec3(1,0,1)), f.x), mix(kHash(i + vec3(0,1,1)), kHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
`;

export function buildSky() {
  const uniforms = {
    uDawn: { value: 0 },
    uTime: { value: 0 },
    uMoonDir: { value: MOON_DIR.clone() },
    uDawnDir: { value: DAWN_DIR.clone() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDawn;
      uniform vec3 uMoonDir;
      uniform vec3 uDawnDir;
      varying vec3 vDir;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 zenith = vec3(0.006, 0.010, 0.030);
        vec3 mid = vec3(0.016, 0.028, 0.070);
        vec3 hor = vec3(0.055, 0.075, 0.130);
        vec3 col = mix(hor, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, zenith, smoothstep(0.22, 0.85, h));
        col = mix(col, hor * 0.75, smoothstep(0.0, -0.25, h));

        // Voie lactée.
        float mw = exp(-pow(dot(d, normalize(vec3(0.42, 0.5, 0.76))) / 0.17, 2.0));
        mw *= 0.35 + 0.65 * kNoise(d * 7.0) * kNoise(d * 2.3 + 4.0) * 1.6;
        col += mw * vec3(0.045, 0.05, 0.08) * (1.0 - uDawn * 0.9) * smoothstep(0.02, 0.35, h);

        // Aube côté dehors.
        vec3 flatDir = normalize(vec3(d.x, 0.0, d.z) + 1e-5);
        float toward = max(dot(flatDir, uDawnDir), 0.0);
        float lowBand = exp(-max(h, 0.0) * 7.0) * pow(toward, 2.5);
        float wide = exp(-max(h, 0.0) * 2.2) * pow(toward, 1.2);
        col += uDawn * (lowBand * vec3(1.05, 0.46, 0.26) + wide * vec3(0.22, 0.16, 0.24) + vec3(0.02, 0.035, 0.07) * smoothstep(0.0, 0.7, h));

        // Lune : halo et disque.
        float md = dot(d, uMoonDir);
        col += vec3(0.20, 0.27, 0.40) * pow(max(md, 0.0), 24.0) * 0.5;
        col += vec3(0.50, 0.58, 0.72) * pow(max(md, 0.0), 900.0) * 0.8;
        float disc = smoothstep(0.99955, 0.99968, md);
        float mare = 0.82 + 0.18 * kNoise(d * 520.0) - 0.12 * kNoise(d * 180.0 + 3.0);
        col = mix(col, vec3(1.7, 1.66, 1.52) * mare, disc);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(950, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.name = 'sky';
  return { mesh: sky, uniforms };
}

export function buildStars(count = 2200) {
  const r = rng(3);
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // Répartition uniforme sur la demi-sphère haute (légèrement sous l'horizon).
    const u = r.range(-0.08, 1);
    const th = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    pos[i * 3] = Math.cos(th) * s * 900;
    pos[i * 3 + 1] = u * 900;
    pos[i * 3 + 2] = Math.sin(th) * s * 900;
    size[i] = Math.pow(r(), 6) * 3.2 + 0.7;
    seed[i] = r();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = { uTime: { value: 0 }, uDawn: { value: 0 }, uPixelRatio: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_Position.z = gl_Position.w * 0.9999;
        float tw = 0.65 + 0.35 * sin(uTime * (0.6 + aSeed * 2.2) + aSeed * 40.0);
        vA = tw * smoothstep(-0.05, 0.25, normalize(position).y);
        gl_PointSize = aSize * uPixelRatio * 1.35;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDawn;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * 1.6, a * a * vA * (1.0 - uDawn * 0.85));
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -9;
  pts.name = 'stars';
  return { points: pts, uniforms };
}
