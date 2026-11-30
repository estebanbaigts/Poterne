// Textures dessinées au canvas : jetons de texte, halos, étendards, registre.

import * as THREE from 'three';
import { NAME } from '../config.js';
import { OFFERS, SAMPLES } from '../content.js';

export const FONTS = {
  display: "'Spectral', Georgia, serif",
  body: "'Hanken Grotesk Variable', system-ui, sans-serif",
  mono: "'Martian Mono Variable', ui-monospace, monospace",
};

// Attend les polices utilisées dans les canvas (avec délai maximal).
export async function loadCanvasFonts() {
  if (!document.fonts?.load) return;
  const loads = [
    document.fonts.load(`italic 400 40px ${FONTS.display}`),
    document.fonts.load(`300 40px ${FONTS.display}`),
    document.fonts.load(`400 40px ${FONTS.display}`),
    document.fonts.load(`500 40px ${FONTS.mono}`),
    document.fonts.load(`500 40px ${FONTS.body}`),
  ];
  await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 2500))]);
}

function canvasTexture(canvas, { srgb = true, mip = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = mip;
  t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  return t;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Jeton : valeur en clair (serif italique, ambre) ou étiquette (mono, glace).
// Avec kicker : petite ligne de type au-dessus (spécimens de l'étape 3).
export function tokenTexture(text, kind, kicker = '') {
  const H = kicker ? 162 : 112;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = kind === 'clear' ? `italic 400 58px ${FONTS.display}` : `500 40px ${FONTS.mono}`;
  const kfont = `600 27px ${FONTS.mono}`;
  ctx.font = font;
  let tw = Math.ceil(ctx.measureText(text).width);
  if (kicker) {
    ctx.font = kfont;
    tw = Math.max(tw, Math.ceil(ctx.measureText(kicker.toUpperCase()).width * 1.18));
  }
  const padX = kind === 'clear' ? 34 : 30;
  c.width = tw + padX * 2 + 8;
  c.height = H;
  const bg = kind === 'clear' ? 'rgba(46, 26, 8, 0.86)' : 'rgba(6, 18, 38, 0.88)';
  const fg = kind === 'clear' ? '#ffc27a' : '#b8e4ff';
  const line = kind === 'clear' ? 'rgba(255, 179, 92, 0.85)' : 'rgba(154, 215, 255, 0.9)';
  roundRect(ctx, 4, 8, c.width - 8, H - 16, kind === 'clear' && !kicker ? 40 : 8);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  if (kicker) {
    ctx.font = kfont;
    ctx.fillStyle = kind === 'clear' ? 'rgba(255, 194, 122, 0.78)' : 'rgba(184, 228, 255, 0.78)';
    const k = kicker.toUpperCase();
    let x = padX + 4;
    for (const ch of k) {
      ctx.fillText(ch, x, 48);
      x += ctx.measureText(ch).width * 1.18;
    }
  }
  ctx.font = font;
  ctx.fillStyle = fg;
  ctx.fillText(text, padX + 4, kicker ? 108 : H / 2 + (kind === 'clear' ? 2 : 1));
  const tex = canvasTexture(c);
  return { texture: tex, aspect: c.width / c.height };
}

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTex = canvasTexture(c, { srgb: false });
  return glowTex;
}

// Étendards des trois offres.
function drawEmblem(ctx, id, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#9ad7ff';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const arch = (x, w, h) => {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, h / 2);
    ctx.lineTo(x - w / 2, -h / 2 + w / 2);
    ctx.arc(x, -h / 2 + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(x + w / 2, h / 2);
    ctx.stroke();
  };
  if (id === 'extension') {
    arch(0, s * 0.62, s);
  } else if (id === 'equipe') {
    arch(-s * 0.46, s * 0.34, s * 0.66);
    arch(0, s * 0.4, s * 0.86);
    arch(s * 0.46, s * 0.34, s * 0.66);
  } else {
    arch(0, s * 0.46, s * 0.82);
    ctx.beginPath();
    ctx.moveTo(-s * 0.48, -s * 0.18);
    ctx.lineTo(-s * 0.7, s * 0.06);
    ctx.lineTo(-s * 0.48, s * 0.3);
    ctx.moveTo(s * 0.48, -s * 0.18);
    ctx.lineTo(s * 0.7, s * 0.06);
    ctx.lineTo(s * 0.48, s * 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

export function bannerTexture(offer) {
  const W = 512;
  const Hh = 1152;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Hh;
  const ctx = c.getContext('2d');
  // Forme : bord bas en queue d'aronde.
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, Hh);
  ctx.lineTo(W / 2, Hh - 150);
  ctx.lineTo(0, Hh);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, Hh);
  g.addColorStop(0, '#17213d');
  g.addColorStop(1, '#0d1428');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Trame du tissu.
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#9ad7ff';
  for (let y = 0; y < Hh; y += 6) ctx.fillRect(0, y, W, 2);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(154, 215, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(26, 26, W - 52, Hh - 52);
  ctx.restore();
  drawEmblem(ctx, offer.id, W / 2, 330, 210);
  ctx.fillStyle = '#ece6da';
  ctx.textAlign = 'center';
  ctx.font = `300 84px ${FONTS.display}`;
  ctx.fillText(offer.name, W / 2, 620);
  ctx.font = `500 26px ${FONTS.mono}`;
  ctx.fillStyle = '#9ad7ff';
  ctx.fillText(NAME.toUpperCase(), W / 2, 690);
  const tex = canvasTexture(c);
  return tex;
}

export const BANNER_TEXTURES = () => OFFERS.map(bannerTexture);

// Registre posé sur la table : la table de correspondance.
export function ledgerTexture() {
  const W = 1024;
  const Hh = 640;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Hh;
  const ctx = c.getContext('2d');
  const page = (x0) => {
    const g = ctx.createLinearGradient(x0, 0, x0 + W / 2, 0);
    const left = x0 === 0;
    g.addColorStop(0, left ? '#cbbd9e' : '#efe3c6');
    g.addColorStop(0.85, left ? '#efe3c6' : '#e8dbbc');
    g.addColorStop(1, left ? '#d9caa8' : '#c8b893');
    ctx.fillStyle = g;
    ctx.fillRect(x0, 0, W / 2, Hh);
  };
  page(0);
  page(W / 2);
  ctx.fillStyle = 'rgba(60, 40, 20, 0.35)';
  ctx.fillRect(W / 2 - 2, 0, 4, Hh);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#3a2a1c';
  ctx.font = `italic 400 44px ${FONTS.display}`;
  ctx.fillText('Table de correspondance', 48, 86);
  ctx.font = `500 15px ${FONTS.mono}`;
  ctx.fillStyle = 'rgba(58, 42, 28, 0.7)';
  ctx.fillText('RESTE SUR CET APPAREIL', 50, 118);
  ctx.strokeStyle = 'rgba(58, 42, 28, 0.25)';
  ctx.lineWidth = 2;
  const rows = SAMPLES.slice(0, 8);
  rows.forEach((s, i) => {
    const col = i < 4 ? 0 : 1;
    const row = i % 4;
    const x = 48 + col * (W / 2);
    const y = (col === 0 ? 190 : 110) + row * 112;
    ctx.beginPath();
    ctx.moveTo(x, y + 26);
    ctx.lineTo(x + W / 2 - 100, y + 26);
    ctx.stroke();
    ctx.fillStyle = '#3a2a1c';
    ctx.font = `italic 400 34px ${FONTS.display}`;
    let label = s.clear;
    while (ctx.measureText(label).width > 380 && label.length > 4) label = label.slice(0, -2);
    if (label !== s.clear) label = label.trimEnd() + '…';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#1d4f86';
    ctx.font = `500 22px ${FONTS.mono}`;
    ctx.fillText('→ ' + s.mask, x + 10, y + 60);
  });
  return canvasTexture(c);
}
