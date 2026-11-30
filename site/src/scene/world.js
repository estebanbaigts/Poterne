// Assemble la scène : rendu, lumières, ciel, relief, muraille, flux.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PALETTE } from '../config.js';
import { lerp, smoothstep } from '../core/math.js';
import { buildFlow, buildVeil } from './flow.js';
import { buildProps } from './props.js';
import { buildSky, buildStars, MOON_DIR } from './sky.js';
import { buildMasonry, patchStone } from './stones.js';
import { buildTerrain, buildTrees, buildVillage } from './terrain.js';

const FOG_NIGHT = new THREE.Color(0x252c3d);
const FOG_DAWN = new THREE.Color(0x4d4656);
const HEMI_SKY_NIGHT = new THREE.Color(0x4a5672);
const HEMI_SKY_DAWN = new THREE.Color(0x8a7486);

export class World {
  constructor(canvas, quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !quality.bloom,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    const r = this.renderer;
    r.setClearColor(PALETTE.night, 1);
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = quality.shadows;
    r.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(FOG_NIGHT.clone(), 0.0062);
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.08, 2400);
    this.scene.add(this.camera);

    // Lumières : lune rasante côté intérieur, ciel, et les feux de la porte.
    this.hemi = new THREE.HemisphereLight(HEMI_SKY_NIGHT.clone(), 0x17181c, 1.1);
    this.scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0xc8d1ea, 2.2);
    this.moon.position.copy(MOON_DIR).multiplyScalar(140).add(new THREE.Vector3(0, 0, -6));
    this.moon.target.position.set(0, 0, -6);
    this.moon.castShadow = quality.shadows;
    const sc = this.moon.shadow.camera;
    sc.left = -70;
    sc.right = 70;
    sc.top = 70;
    sc.bottom = -70;
    sc.near = 20;
    sc.far = 320;
    this.moon.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
    this.moon.shadow.bias = -0.0006;
    this.moon.shadow.normalBias = 0.05;
    this.scene.add(this.moon, this.moon.target);

    // Ciel et étoiles.
    this.sky = buildSky();
    this.stars = buildStars(quality.name === 'low' ? 1200 : 2200);
    this.scene.add(this.sky.mesh, this.stars.points);

    // Relief, arbres, village.
    this.terrain = buildTerrain(quality);
    this.trees = buildTrees(quality);
    this.village = buildVillage();
    this.scene.add(this.terrain, this.trees, this.village.group);

    // Muraille.
    const stoneMat = patchStone(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0 }));
    const mortarMat = patchStone(new THREE.MeshStandardMaterial({ color: 0x45464b, roughness: 1 }), { grain: 0.6 });
    const roofMat = patchStone(new THREE.MeshStandardMaterial({ color: 0x2c3448, roughness: 0.75, flatShading: true }), {
      grain: 0.5,
      damp: false,
    });
    const archMat = patchStone(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
    this.masonry = buildMasonry({ stoneMat, mortarMat, roofMat, archMat, chamfer: quality.chamfer });
    this.scene.add(this.masonry.group);

    // Accessoires et flux.
    this.props = buildProps(quality);
    this.scene.add(this.props.group);
    this.veil = buildVeil();
    this.scene.add(this.veil.mesh);
    this.flow = buildFlow({ quality, sources: this.village.sources, beacons: this.props.anchors.beacons });
    this.scene.add(this.flow.group);

    this.setupComposer();
    this.size = { w: 1, h: 1, dpr: 1 };
  }

  setupComposer() {
    const q = this.quality;
    if (this.composer) {
      this.composer.dispose?.();
      this.composer = null;
    }
    if (!q.bloom) return;
    const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: q.msaa });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.72, 0.62, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  applyQuality(q) {
    const shadowsChanged = q.shadows !== this.quality.shadows;
    const bloomChanged = q.bloom !== this.quality.bloom || q.msaa !== this.quality.msaa;
    this.quality = q;
    if (shadowsChanged) {
      this.renderer.shadowMap.enabled = q.shadows;
      this.moon.castShadow = q.shadows;
      this.scene.traverse((o) => {
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => (m.needsUpdate = true));
        }
      });
    }
    if (bloomChanged) this.setupComposer();
    this.resize(this.size.w, this.size.h, this.size.offset);
  }

  resize(w, h, offset = { x: 0, y: 0 }) {
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.dprMax);
    this.size = { w, h, dpr, offset };
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Décale le cadrage : la scène glisse à droite (ordinateur) ou en haut (mobile).
    if (offset.x || offset.y) this.camera.setViewOffset(w, h, -offset.x, offset.y, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      const bs = this.quality.name === 'high' ? 0.5 : 0.35;
      this.bloom.resolution.set(Math.round(w * dpr * bs), Math.round(h * dpr * bs));
    }
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    this.flow.setScale((h * dpr * 0.5) / Math.tan(fovRad / 2));
    this.stars.uniforms.uPixelRatio.value = dpr;
  }

  // state : { t, dt, station, mask, dawn, specimenWeight, tokenWeight, instant }
  update(state) {
    const { t, dt, mask, dawn } = state;
    this.sky.uniforms.uDawn.value = dawn;
    this.sky.uniforms.uTime.value = t;
    this.stars.uniforms.uTime.value = t;
    this.stars.uniforms.uDawn.value = dawn;
    this.veil.uniforms.uTime.value = t;
    this.veil.uniforms.uMask.value = mask;
    this.props.lights.gate.intensity = 34 * mask * (0.9 + 0.1 * Math.sin(t * 2.3));
    this.props.update(t);
    this.flow.update(t, dt, { ...state, cam: this.camera.position });

    this.scene.fog.color.copy(FOG_NIGHT).lerp(FOG_DAWN, dawn);
    this.scene.fog.density = lerp(0.0062, 0.0042, smoothstep(0, 1, state.aerial));
    this.hemi.color.copy(HEMI_SKY_NIGHT).lerp(HEMI_SKY_DAWN, dawn);
    this.hemi.intensity = lerp(1.1, 1.5, dawn);
    this.moon.intensity = lerp(2.2, 1.5, dawn);

    // L'échelle des points dépend du champ de vision courant.
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    this.flow.setScale((this.size.h * this.size.dpr * 0.5) / Math.tan(fovRad / 2));
  }

  render() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  stats() {
    const i = this.renderer.info;
    return { calls: i.render.calls, tris: i.render.triangles, points: i.render.points };
  }
}
