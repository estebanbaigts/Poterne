// Assemblage de la version 2 : bureau, Thomas, écran, ville, serveurs, flux.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PALETTE } from '../config.js';
import { lerp, smoothstep } from '../core/math.js';
import { buildSky, buildStars } from '../scene/sky.js';
import { buildCity } from './city.js';
import { buildOffice } from './office.js';
import { Person } from './person.js';
import { Screen, screenState } from './screen.js';
import { buildStream } from './stream.js';

export class WorldV2 {
  constructor(canvas, quality) {
    this.quality = quality;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !quality.bloom, powerPreference: 'high-performance', stencil: false }));
    r.setClearColor(PALETTE.night, 1);
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = quality.shadows;
    r.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x1b2233, 0.0021);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 2600);
    this.scene.add(this.camera);

    this.hemi = new THREE.HemisphereLight(0x46557a, 0x1a1b20, 0.85);
    this.scene.add(this.hemi);
    // Lueur de la ville par la fenêtre.
    const cityGlow = new THREE.DirectionalLight(0x8aa2d0, 0.35);
    cityGlow.position.set(-2, 3, -8);
    this.scene.add(cityGlow);

    this.sky = buildSky();
    this.stars = buildStars(quality.name === 'low' ? 900 : 1600);
    this.scene.add(this.sky.mesh, this.stars.points);

    this.city = buildCity(quality);
    this.office = buildOffice(quality);
    this.person = new Person();
    this.person.group.position.set(0, 0, 0.02);
    this.scene.add(this.city.group, this.office.group, this.person.group);

    this.screen = new Screen();
    this.office.screenMat.map = this.screen.texture;
    this.office.screenMat.color.set(0xffffff);
    this.office.screenMat.needsUpdate = true;

    this.stream = buildStream(quality);
    this.scene.add(this.stream.group);

    this.screenPos = new THREE.Vector3();
    this.setupComposer();
    this.size = { w: 1, h: 1, dpr: 1, offset: { x: 0, y: 0 } };
  }

  setupComposer() {
    const q = this.quality;
    this.composer = null;
    if (!q.bloom) return;
    const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: q.msaa });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.45, 0.93);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  applyQuality(q) {
    const shadows = q.shadows !== this.quality.shadows;
    const bloom = q.bloom !== this.quality.bloom || q.msaa !== this.quality.msaa;
    this.quality = q;
    if (shadows) {
      this.renderer.shadowMap.enabled = q.shadows;
      this.office.lamp.castShadow = q.shadows;
      this.scene.traverse((o) => {
        if (!o.material) return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true));
      });
    }
    if (bloom) this.setupComposer();
    this.resize(this.size.w, this.size.h, this.size.offset);
  }

  resize(w, h, offset = { x: 0, y: 0 }) {
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.dprMax);
    this.size = { w, h, dpr, offset };
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    if (offset.x || offset.y) this.camera.setViewOffset(w, h, -offset.x, offset.y, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      const bs = this.quality.name === 'high' ? 0.5 : 0.35;
      this.bloom.resolution.set(Math.round(w * dpr * bs), Math.round(h * dpr * bs));
    }
    this.stars.uniforms.uPixelRatio.value = dpr;
  }

  update({ t, dt, p, instant }) {
    const s = screenState(p);
    this.office.setLid(s.lid);
    // L'écran (canvas 1280x800) est redessiné 25 fois par seconde au plus.
    this.screenClock = (this.screenClock ?? 1) + dt;
    if (instant || this.screenClock >= 0.04) {
      if (this.screen.update(s, t)) this.screenClock = 0;
    }
    this.office.screenMat.color.setScalar(0.2 + 0.66 * s.power);
    if (s.power < 0.02) this.office.screenMat.color.setScalar(0);
    this.office.screenLight.intensity = 0.32 * s.power;
    this.office.screenCenter(this.screenPos);

    // Thomas : mains sur le clavier dès que l'écran est allumé.
    const reach = smoothstep(0.35, 0.7, s.lid);
    const pad = (s.modal > 0.2 ? 1 : 0) * smoothstep(3.9, 4.0, p) * (1 - smoothstep(4.2, 4.3, p));
    this.person.pose({ t, reach, typing: s.typing, pad });

    this.stream.update({ t, dt, p, screen: this.screenPos, cam: this.camera.position, instant });
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    this.stream.setScale((this.size.h * this.size.dpr * 0.5) / Math.tan(fovRad / 2));

    this.city.update(t);
    this.sky.uniforms.uTime.value = t;
    this.stars.uniforms.uTime.value = t;
    // Le brouillard s'ouvre quand on suit les données vers les serveurs.
    const out = Math.max(smoothstep(2.3, 3, p) * (1 - smoothstep(3.3, 3.8, p)), smoothstep(5.4, 6, p) * (1 - smoothstep(6.3, 6.8, p)), smoothstep(7.3, 8, p));
    this.scene.fog.density = lerp(0.0021, 0.0014, out);
    return s;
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
