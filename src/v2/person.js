// Thomas : personnage stylisé, assis face à son ordinateur (vers -z).
// Membres en cylindres et rotules, bras posés par une IK à deux os.

import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();

// Segment entre deux points : cylindre unitaire orienté et étiré.
class Segment {
  constructor(r0, r1, mat) {
    const g = new THREE.CylinderGeometry(r1, r0, 1, 14, 1, true);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = true;
  }
  set(a, b) {
    _d.subVectors(b, a);
    const len = _d.length();
    this.mesh.position.copy(a).addScaledVector(_d, 0.5);
    this.mesh.scale.set(1, len, 1);
    _q.setFromUnitVectors(UP, _d.normalize());
    this.mesh.quaternion.copy(_q);
  }
}

function joint(r, mat) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
  m.castShadow = true;
  return m;
}

// IK analytique : coude entre épaule S et poignet W, plié vers le pôle P.
function solveElbow(out, S, W, a, b, pole) {
  const dir = new THREE.Vector3().subVectors(W, S);
  let d = dir.length();
  d = Math.min(d, a + b - 1e-3);
  dir.normalize();
  const along = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - along * along));
  const bend = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return out.copy(S).addScaledVector(dir, along).addScaledVector(bend, h);
}

export class Person {
  constructor() {
    const g = new THREE.Group();
    g.name = 'thomas';
    this.group = g;
    const skin = new THREE.MeshStandardMaterial({ color: 0xc48c6a, roughness: 0.7 });
    const sweater = new THREE.MeshStandardMaterial({ color: 0x35546b, roughness: 0.9 });
    const collar = new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.8 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x2a2d35, roughness: 0.9 });
    const shoes = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x2c1e17, roughness: 0.85 });
    const frames = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.4, metalness: 0.3 });
    this.mats = { skin, sweater };

    // Bassin et torse (légèrement penché vers l'écran).
    const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.12, 6, 16), pants);
    hips.rotation.z = Math.PI / 2;
    hips.scale.set(1, 1, 0.95);
    hips.position.set(0, 0.56, 0.1);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.3, 8, 18), sweater);
    torso.scale.set(1.24, 1, 0.8);
    torso.position.set(0, 0.84, 0.05);
    torso.rotation.x = -0.14;
    this.torso = torso;
    const neckband = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 8, 20), collar);
    neckband.rotation.x = Math.PI / 2 - 0.2;
    neckband.position.set(0, 1.105, 0.0);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 12), skin);
    neck.position.set(0, 1.14, -0.01);
    g.add(hips, torso, neckband, neck);

    // Tête : crâne, cheveux, oreilles, lunettes.
    const head = new THREE.Group();
    head.position.set(0, 1.27, -0.035);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 28, 20), skin);
    skull.scale.set(0.9, 1.08, 1);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.112, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), hair);
    hairCap.scale.set(0.93, 1.06, 1.04);
    hairCap.rotation.x = 0.42;
    hairCap.position.set(0, 0.012, 0.008);
    const nape = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), hair);
    nape.scale.set(0.9, 0.7, 0.75);
    nape.position.set(0, -0.01, 0.035);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), skin);
      ear.scale.set(0.5, 1, 0.8);
      ear.position.set(sx * 0.094, -0.005, 0.005);
      head.add(ear);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), skin);
    nose.scale.set(0.8, 1, 1.2);
    nose.position.set(0, -0.012, -0.102);
    const glasses = new THREE.Group();
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0042, 8, 24), frames);
      ring.position.set(sx * 0.036, 0.008, -0.103);
      ring.scale.set(1.12, 0.86, 1);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.1), frames);
      arm.position.set(sx * 0.066, 0.012, -0.055);
      glasses.add(ring, arm);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.004, 0.004), frames);
    bridge.position.set(0, 0.014, -0.105);
    glasses.add(bridge);
    head.add(skull, hairCap, nape, nose, glasses);
    head.traverse((o) => o.isMesh && (o.castShadow = true));
    head.rotation.x = -0.32;
    this.head = head;
    g.add(head);

    // Jambes, assis.
    const legs = [];
    for (const sx of [-1, 1]) {
      const hip = new THREE.Vector3(sx * 0.095, 0.56, 0.08);
      const knee = new THREE.Vector3(sx * 0.115, 0.57, -0.33);
      const ankle = new THREE.Vector3(sx * 0.125, 0.09, -0.37);
      const thigh = new Segment(0.075, 0.064, pants);
      thigh.set(hip, knee);
      const shin = new Segment(0.058, 0.05, pants);
      shin.set(knee, ankle);
      const kj = joint(0.064, pants);
      kj.position.copy(knee);
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 10), shoes);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(ankle.x, 0.05, ankle.z - 0.06);
      g.add(thigh.mesh, shin.mesh, kj, foot);
      legs.push({ thigh, shin });
    }

    // Bras : épaule → coude → poignet → main.
    this.arms = [-1, 1].map((sx) => {
      const upper = new Segment(0.052, 0.046, sweater);
      const fore = new Segment(0.044, 0.036, sweater);
      const sj = joint(0.058, sweater);
      const ej = joint(0.047, sweater);
      const cuff = joint(0.038, sweater);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skin);
      hand.scale.set(0.042, 0.02, 0.07);
      hand.castShadow = true;
      g.add(upper.mesh, fore.mesh, sj, ej, cuff, hand);
      return {
        sx,
        upper,
        fore,
        sj,
        ej,
        cuff,
        hand,
        shoulder: new THREE.Vector3(sx * 0.19, 1.04, -0.02),
        elbow: new THREE.Vector3(),
        wrist: new THREE.Vector3(),
        pole: new THREE.Vector3(sx * 0.75, -0.55, 0.35).normalize(),
      };
    });
    this.restWrist = [new THREE.Vector3(-0.25, 0.768, -0.4), new THREE.Vector3(0.25, 0.768, -0.4)];
    this.typeWrist = [new THREE.Vector3(-0.085, 0.784, -0.505), new THREE.Vector3(0.085, 0.784, -0.505)];
    this.padWrist = new THREE.Vector3(0.03, 0.776, -0.47);
    this.pose({ t: 0, reach: 0, typing: 0, pad: 0 });
  }

  // reach : 0 mains posées sur le bureau, 1 mains sur le clavier.
  // typing : intensité de la frappe. pad : main droite sur le pavé tactile.
  pose({ t, reach, typing, pad = 0 }) {
    const tmp = new THREE.Vector3();
    this.arms.forEach((arm, i) => {
      arm.wrist.lerpVectors(this.restWrist[i], this.typeWrist[i], reach);
      if (i === 1 && pad > 0) arm.wrist.lerp(this.padWrist, pad);
      const ph = i * 1.7;
      const k = typing * (1 - (i === 1 ? pad : 0));
      arm.wrist.y += k * 0.009 * Math.max(0, Math.sin(t * 15 + ph)) * Math.max(0, Math.sin(t * 6.3 + ph * 2));
      arm.wrist.x += k * 0.012 * Math.sin(t * 2.7 + ph);
      arm.wrist.z += k * 0.008 * Math.sin(t * 3.9 + ph * 1.3);
      solveElbow(arm.elbow, arm.shoulder, arm.wrist, 0.29, 0.31, arm.pole);
      arm.upper.set(arm.shoulder, arm.elbow);
      arm.fore.set(arm.elbow, arm.wrist);
      arm.sj.position.copy(arm.shoulder);
      arm.ej.position.copy(arm.elbow);
      arm.cuff.position.copy(arm.wrist);
      // Main dans l'axe de l'avant-bras, à plat.
      tmp.subVectors(arm.wrist, arm.elbow).setY(0).normalize();
      arm.hand.position.copy(arm.wrist).addScaledVector(tmp, 0.05);
      arm.hand.position.y -= 0.004;
      arm.hand.rotation.set(0, Math.atan2(tmp.x, tmp.z), 0);
    });
    // Respiration et tête qui suit la frappe.
    const br = Math.sin(t * 1.4) * 0.006;
    this.torso.scale.y = 1 + br;
    this.head.position.y = 1.27 + br * 0.4;
    this.head.rotation.x = -0.32 + typing * 0.03 * Math.sin(t * 0.9) + (1 - reach) * 0.12;
    this.head.rotation.y = typing * 0.04 * Math.sin(t * 0.7);
  }
}
