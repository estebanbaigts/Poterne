// La ville la nuit, vue du bureau de Thomas (au 12e étage environ), et au
// loin les serveurs du service d'IA. Immeubles instanciés, fenêtres
// procédurales dans le shader.

import * as THREE from 'three';
import { rng } from '../core/math.js';
import { glowTexture } from '../scene/textures.js';
import { ROOM } from './office.js';

export const GROUND_Y = -38;
// Sommet de la tour des serveurs : point d'arrivée des données.
export const SERVER = { x: -46, z: -430, w: 40, h: 124 };
export const SERVER_TOP = new THREE.Vector3(SERVER.x, GROUND_Y + SERVER.h + 6, SERVER.z);

const FACADE_GLSL = /* glsl */ `
  float bh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`;

function buildingMaterial({ server = false } = {}) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uBase: { value: new THREE.Color(server ? 0x10161f : 0x161a22) },
      uTime: { value: 0 },
      uLit: { value: 1 },
    },
  ]);
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    defines: server ? { SERVER: '' } : {},
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec3 vWP;
      varying vec3 vN;
      varying float vSeed;
      varying float vDepth;
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = vec4(position, 1.0);
        mat3 nm = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
          nm = nm * mat3(instanceMatrix);
          vSeed = aSeed;
        #else
          vSeed = 0.37;
        #endif
        wp = modelMatrix * wp;
        vWP = wp.xyz;
        vN = normalize(nm * normal);
        vec4 mvPosition = viewMatrix * wp;
        vDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vDepth;
      uniform vec3 uBase;
      uniform float uTime;
      uniform float uLit;
      varying vec3 vWP;
      varying vec3 vN;
      varying float vSeed;
      #include <fog_pars_fragment>
      ${FACADE_GLSL}
      void main() {
        vec3 n = normalize(vN);
        vec3 col = uBase * (0.75 + 0.35 * n.y + 0.15 * n.x);
        if (abs(n.y) < 0.5) {
          vec2 uv = vec2(abs(n.x) > 0.5 ? vWP.z : vWP.x, vWP.y);
          #ifdef SERVER
            // Bandes verticales glacées et lignes de baies qui clignotent.
            float strip = smoothstep(0.08, 0.0, abs(fract(uv.x / 4.0) - 0.5) - 0.42);
            float floorLine = step(0.92, fract(uv.y / 3.0));
            vec2 cell = floor(uv / vec2(1.2, 3.0));
            float blink = step(0.55, bh(cell + floor(uTime * (0.6 + bh(cell) * 1.4))));
            vec3 ice = vec3(0.45, 0.78, 1.0);
            float fine = 1.0 - smoothstep(260.0, 520.0, vDepth);
            col += strip * ice * 1.1 + floorLine * ice * 0.25 * fine + mix(0.12, blink * step(0.2, fract(uv.x / 1.2)), fine) * (1.0 - strip) * ice * 0.4;
          #else
            vec2 sz = vec2(3.2, 3.4);
            vec2 cell = floor(uv / sz);
            vec2 f = fract(uv / sz);
            // Bords de fenêtre adoucis selon la taille du pixel (pas de scintillement).
            vec2 fw = max(fwidth(uv / sz), vec2(1e-4));
            vec2 lo = smoothstep(vec2(0.16, 0.24) - fw, vec2(0.16, 0.24) + fw, f);
            vec2 hi = 1.0 - smoothstep(vec2(0.84, 0.8) - fw, vec2(0.84, 0.8) + fw, f);
            float win = lo.x * lo.y * hi.x * hi.y;
            // Graine arrondie : l'interpolation la fait varier d'un pixel à l'autre.
            float sd = floor(vSeed * 997.0 + 0.5);
            float r = bh(cell + vec2(sd * 0.731, sd * 0.379));
            float lit = step(0.64, r) * uLit;
            vec3 warm = vec3(1.0, 0.7, 0.4);
            vec3 cool = vec3(0.7, 0.82, 1.0);
            vec3 wc = mix(warm, cool, step(0.8, bh(cell * 1.7 + 3.1)));
            vec3 detail = mix(col, vec3(0.02, 0.025, 0.035), win * 0.7) + win * lit * wc * (0.5 + 0.8 * bh(cell + 7.3)) * 1.15;
            // Au loin, la grille devient plus fine qu'un pixel : on passe à la moyenne
            // (fondu selon la distance, sans grain).
            vec3 avg = col * 0.75 + wc * 0.16 * uLit;
            float sub = smoothstep(0.22, 0.55, max(fw.x, fw.y));
            col = mix(detail, avg, max(sub, smoothstep(180.0, 520.0, vDepth)));
          #endif
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

function groundMaterial() {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]);
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */ `
      varying vec3 vWP;
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWP;
      #include <fog_pars_fragment>
      void main() {
        vec2 g = abs(fract(vWP.xz / 60.0) - 0.5) * 60.0;
        float road = step(g.x, 7.0) + step(g.y, 7.0);
        road = min(road, 1.0);
        float lane = (step(g.x, 0.25) * step(7.0, g.y)) + (step(g.y, 0.25) * step(7.0, g.x));
        vec3 col = mix(vec3(0.02, 0.022, 0.028), vec3(0.06, 0.06, 0.07), road);
        col += lane * vec3(0.5, 0.42, 0.3) * 0.5;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

export function buildCity(quality) {
  const group = new THREE.Group();
  group.name = 'city';
  const r = rng(77);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), groundMaterial());
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND_Y;
  group.add(ground);

  // Immeubles : un îlot par case de 60 m, routes de 14 m.
  const mat = buildingMaterial();
  const max = quality.name === 'low' ? 700 : 1300;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  const seeds = new Float32Array(max);
  const d = new THREE.Object3D();
  // Ligne de vue de la fenêtre vers les serveurs : on y garde des toits bas.
  const eye = new THREE.Vector3(0, 1.4, ROOM.windowZ);
  const sight = new THREE.Vector3().subVectors(SERVER_TOP, eye);
  let n = 0;
  for (let gx = -14; gx <= 14 && n < max; gx++) {
    for (let gz = -16; gz <= 6 && n < max; gz++) {
      const cx = gx * 60;
      const cz = gz * 60 - 30;
      // Immeuble de Thomas et abords.
      if (Math.abs(cx) < 70 && cz > -60 && cz < 90) continue;
      if (Math.hypot(cx - SERVER.x, cz - SERVER.z) < 90) continue;
      const count = 1 + Math.floor(r() * 3);
      // Bâtiments côte à côte dans l'îlot, sans chevauchement (pas de
      // faces confondues qui scintillent).
      const slot = 46 / count;
      for (let k = 0; k < count && n < max; k++) {
        const w = r.range(Math.min(12, slot - 3), slot - 3);
        const dz = r.range(16, 42);
        const x = cx - 23 + slot * (k + 0.5) + r.range(-1, 1);
        const z = cz + r.range(-(23 - dz / 2), 23 - dz / 2);
        const dist = Math.hypot(x, z);
        let h = 14 + Math.pow(r(), 2.2) * 110 * (0.6 + Math.min(1, dist / 400) * 0.6);
        // Garde la vue sur les serveurs.
        if (z < 0) {
          const t = (z - eye.z) / sight.z;
          if (t > 0 && t < 1) {
            const lx = eye.x + sight.x * t;
            const ly = eye.y + sight.y * t;
            if (Math.abs(x - lx) < w / 2 + 24) h = Math.min(h, ly - GROUND_Y - 8);
          }
        }
        if (h < 8) continue;
        d.position.set(x, GROUND_Y, z);
        d.scale.set(w, h, dz);
        d.rotation.y = 0;
        d.updateMatrix();
        mesh.setMatrixAt(n, d.matrix);
        seeds[n] = r();
        n++;
      }
    }
  }
  mesh.count = n;
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.frustumCulled = false;
  group.add(mesh);

  // Immeuble de Thomas : façade percée de sa fenêtre, côtés et toit.
  const W = 48;
  const top = 26;
  const facadeShape = new THREE.Shape();
  facadeShape.moveTo(-W / 2, GROUND_Y);
  facadeShape.lineTo(W / 2, GROUND_Y);
  facadeShape.lineTo(W / 2, top);
  facadeShape.lineTo(-W / 2, top);
  facadeShape.closePath();
  const { win } = ROOM;
  const hole = new THREE.Path();
  hole.moveTo(win.x0, win.y0);
  hole.lineTo(win.x0, win.y1);
  hole.lineTo(win.x1, win.y1);
  hole.lineTo(win.x1, win.y0);
  hole.closePath();
  facadeShape.holes.push(hole);
  const office = new THREE.Group();
  const facade = new THREE.Mesh(new THREE.ShapeGeometry(facadeShape), buildingMaterial());
  facade.rotation.y = Math.PI;
  facade.position.z = ROOM.windowZ - 0.22;
  // La face avant de la boîte (groupe 5) est remplacée par la façade percée.
  const bodyGeo = new THREE.BoxGeometry(W, top - GROUND_Y, 34);
  bodyGeo.groups = bodyGeo.groups.filter((gr) => gr.materialIndex !== 5);
  const bmat = buildingMaterial();
  const body = new THREE.Mesh(bodyGeo, [bmat, bmat, bmat, bmat, bmat, bmat]);
  body.position.set(0, (top + GROUND_Y) / 2, ROOM.windowZ - 0.22 + 17 + 0.05);
  office.add(facade, body);
  group.add(office);

  // Serveurs du service : tour, halls et balise.
  const smat = buildingMaterial({ server: true });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(SERVER.w, SERVER.h, SERVER.w), smat);
  tower.position.set(SERVER.x, GROUND_Y + SERVER.h / 2, SERVER.z);
  const hall1 = new THREE.Mesh(new THREE.BoxGeometry(110, 22, 70), smat);
  hall1.position.set(SERVER.x + 20, GROUND_Y + 11, SERVER.z - 20);
  const hall2 = new THREE.Mesh(new THREE.BoxGeometry(70, 34, 50), smat);
  hall2.position.set(SERVER.x - 50, GROUND_Y + 17, SERVER.z + 10);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, 18, 8), new THREE.MeshBasicMaterial({ color: 0x1b2330 }));
  antenna.position.set(SERVER.x, GROUND_Y + SERVER.h + 9, SERVER.z);
  group.add(tower, hall1, hall2, antenna);
  const beaconMat = new THREE.SpriteMaterial({
    map: glowTexture(),
    color: new THREE.Color(0x9ad7ff).multiplyScalar(2.2),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    fog: false,
  });
  const beacon = new THREE.Sprite(beaconMat);
  beacon.position.copy(SERVER_TOP);
  beacon.scale.set(46, 46, 1);
  const halo = new THREE.Sprite(beaconMat.clone());
  halo.material.color = new THREE.Color(0x9ad7ff).multiplyScalar(0.32);
  halo.position.set(SERVER.x, GROUND_Y + SERVER.h * 0.6, SERVER.z);
  halo.scale.set(260, 260, 1);
  group.add(beacon, halo);

  // Lampadaires et voitures : points lumineux le long des rues.
  const lamps = [];
  for (let gx = -14; gx <= 14; gx++) {
    for (let k = 0; k < 24; k++) {
      lamps.push(gx * 60 + 30 + 6, GROUND_Y + 6, -900 + k * 45);
      lamps.push(gx * 60 + 30 - 6, GROUND_Y + 6, -900 + k * 45 + 22);
    }
  }
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3));
  const lampPts = new THREE.Points(
    lampGeo,
    new THREE.PointsMaterial({ color: 0xffb36b, size: 2.2, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  group.add(lampPts);

  const carCount = quality.name === 'low' ? 140 : 320;
  const carGeo = new THREE.BufferGeometry();
  const carPos = new Float32Array(carCount * 3);
  const carSeed = new Float32Array(carCount * 2);
  for (let i = 0; i < carCount; i++) {
    carSeed[i * 2] = r();
    carSeed[i * 2 + 1] = r();
  }
  carGeo.setAttribute('position', new THREE.BufferAttribute(carPos, 3));
  carGeo.setAttribute('aSeed', new THREE.BufferAttribute(carSeed, 2));
  const carUniforms = { uTime: { value: 0 } };
  const cars = new THREE.Points(
    carGeo,
    new THREE.ShaderMaterial({
      uniforms: carUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aSeed;
        uniform float uTime;
        varying vec3 vC;
        void main() {
          float lane = floor(aSeed.x * 29.0) - 14.0;
          float dir = aSeed.y > 0.5 ? 1.0 : -1.0;
          float t = fract(aSeed.y * 7.0 + uTime * 0.012 * (0.6 + aSeed.x) * dir);
          bool alongZ = aSeed.x > 0.5;
          vec3 p = alongZ ? vec3(lane * 60.0 + 2.5 * dir, ${GROUND_Y.toFixed(1)} + 0.8, -940.0 + t * 1100.0)
                          : vec3(-900.0 + t * 1800.0, ${GROUND_Y.toFixed(1)} + 0.8, -30.0 + lane * 60.0 + 2.5 * dir);
          vC = dir > 0.0 ? vec3(1.0, 0.92, 0.8) : vec3(1.0, 0.25, 0.2);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(900.0 / -mv.z, 1.0, 6.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vC;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vC * 1.6, smoothstep(0.5, 0.0, d));
        }
      `,
    }),
  );
  cars.frustumCulled = false;
  group.add(cars);

  return {
    group,
    update(t) {
      smat.uniforms.uTime.value = t;
      carUniforms.uTime.value = t;
    },
  };
}
