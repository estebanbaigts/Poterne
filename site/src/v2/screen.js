// Écran de l'ordinateur : navigateur et assistant IA générique (sans marque),
// dessiné au canvas. Tout dépend de la progression p du récit : frappe,
// fiche collée, envoi, réponse, puis installation de Poterne, remplacement
// avant l'envoi et remise en clair de la réponse.

import * as THREE from 'three';
import { NAME } from '../config.js';
import { clamp, smoothstep } from '../core/math.js';
import { FONTS } from '../scene/textures.js';
import { ASSISTANT, SHOW_BRAND, drawAssistantLogo } from './brand.js';
import { DOSSIER, PROMPT } from './content.js';

const W = 1280;
const H = 800;
const C = {
  chrome: '#1c1f26',
  bar: '#262a33',
  page: '#14161b',
  side: '#101216',
  bubble: '#272c36',
  card: '#1b1f27',
  text: '#e7e5e0',
  soft: '#9aa1ad',
  faint: '#5d6470',
  clear: '#ffb35c',
  mask: '#9ad7ff',
  stamp: '#ff7a6b',
};

const sub = (k) => DOSSIER.rows.find((r) => r.k === k);
const NOM = sub('Nom');
const MAIL = sub('E-mail');
const TEL = sub('Téléphone');
const ADR = sub('Adresse');
const IBAN = sub('IBAN');

// Réponse de l'assistant : segments de texte ; { v } = donnée sensible.
const REPLY = [
  [{ t: 'Objet : votre remboursement', b: true }],
  [],
  [{ t: 'Bonjour ' }, { v: NOM }, { t: ',' }],
  [],
  [{ t: 'Votre colis n’est jamais arrivé au ' }, { v: ADR }, { t: '.' }],
  [{ t: 'Nous vous remboursons sur le compte ' }, { v: IBAN }, { t: '.' }],
  [{ t: 'Une question ? Écrivez à ' }, { v: MAIL }],
  [{ t: 'ou appelez-nous au ' }, { v: TEL }, { t: '.' }],
  [],
  [{ t: 'Bien cordialement,' }],
];
const REPLY_CHARS = REPLY.reduce((a, l) => a + l.reduce((b, s) => b + (s.t ?? s.v.clear).length, 0) + 1, 0);

// État de l'écran pour une progression p (0 à 8).
export function screenState(p) {
  const s = {};
  if (p < 0.2) s.lid = 0;
  else if (p < 0.62) s.lid = smoothstep(0.2, 0.62, p);
  else if (p < 3.45) s.lid = 1;
  else if (p < 3.68) s.lid = 1 - smoothstep(3.45, 3.68, p);
  else if (p < 3.78) s.lid = 0;
  else s.lid = smoothstep(3.78, 4.1, p);
  s.power = smoothstep(0.45, 0.85, s.lid);
  s.phase = p < 3.7 ? 'A' : 'B';
  if (s.phase === 'A') {
    s.typed = clamp((p - 0.55) / 0.27, 0, 1);
    s.paste = smoothstep(0.84, 0.9, p);
    s.highlight = 0;
    s.replace = 0;
    s.send = smoothstep(1.22, 1.34, p);
    s.reply = clamp((p - 1.36) / 0.46, 0, 1);
    s.restore = 1;
    s.modal = 0;
    s.installed = 0;
  } else {
    s.modal = smoothstep(3.85, 3.95, p) * (1 - smoothstep(4.3, 4.38, p));
    s.pressed = p > 4.04 ? 1 : 0;
    s.installed = smoothstep(4.1, 4.16, p);
    s.toast = smoothstep(4.12, 4.18, p) * (1 - smoothstep(4.42, 4.5, p));
    s.typed = clamp((p - 4.4) / 0.22, 0, 1);
    s.paste = smoothstep(4.62, 4.67, p);
    s.highlight = smoothstep(4.69, 4.74, p);
    s.replace = smoothstep(4.75, 4.83, p);
    s.send = smoothstep(5.3, 5.42, p);
    s.thinking = p > 5.42 && p < 6.3 ? 1 : 0;
    s.reply = clamp((p - 6.3) / 0.36, 0, 1);
    s.restore = smoothstep(6.72, 6.86, p);
  }
  // Frappe : les mains bougent pendant la saisie.
  s.typing = (s.typed > 0 && s.typed < 1) || (s.paste > 0 && s.paste < 1) ? 1 : 0;
  return s;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function archIcon(ctx, x, y, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.32, y + s * 0.42);
  ctx.lineTo(x - s * 0.32, y - s * 0.02);
  ctx.arc(x, y - s * 0.02, s * 0.32, Math.PI, 0);
  ctx.lineTo(x + s * 0.32, y + s * 0.42);
  ctx.stroke();
  ctx.restore();
}

export class Screen {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.key = '';
  }

  // Redessine seulement si l'état visible a changé.
  update(s, t) {
    const q = (v, n = 60) => Math.round(v * n);
    const caret = s.typed > 0 && s.typed < 1 ? Math.floor(t * 2.2) % 2 : 0;
    const dots = s.thinking ? Math.floor(t * 3) % 3 : 0;
    const key = [s.phase, q(s.power, 20), q(s.typed, 200), q(s.paste), q(s.highlight), q(s.replace), q(s.send), q(s.reply, 300), q(s.restore), q(s.modal), s.pressed, q(s.installed), q(s.toast ?? 0), caret, dots].join('|');
    if (key === this.key) return false;
    this.key = key;
    this.draw(s, caret, dots);
    this.texture.needsUpdate = true;
    return true;
  }

  draw(s, caret, dots) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = C.page;
    ctx.fillRect(0, 0, W, H);
    this.drawChrome(s);
    this.drawSidebar();
    this.drawConversation(s, caret, dots);
    if (s.modal > 0) this.drawModal(s);
    if ((s.toast ?? 0) > 0) this.drawToast(s.toast);
    ctx.restore();
  }

  drawChrome(s) {
    const ctx = this.ctx;
    ctx.fillStyle = C.chrome;
    ctx.fillRect(0, 0, W, 104);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#4a505c';
      ctx.beginPath();
      ctx.arc(26 + i * 22, 28, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    rr(this.ctx, 108, 10, 260, 44, 10);
    ctx.fillStyle = C.bar;
    ctx.fill();
    ctx.fillStyle = C.text;
    ctx.font = `500 21px ${FONTS.body}`;
    ctx.textBaseline = 'middle';
    const tabX = drawAssistantLogo(ctx, 136, 32, 22, C.text) ? 158 : 132;
    ctx.fillStyle = C.text;
    ctx.fillText(ASSISTANT.name, tabX, 33);
    ctx.fillStyle = C.bar;
    ctx.fillRect(0, 54, W, 50);
    rr(ctx, 120, 62, 900, 34, 17);
    ctx.fillStyle = '#1a1d23';
    ctx.fill();
    ctx.fillStyle = C.soft;
    ctx.font = `400 19px ${FONTS.body}`;
    ctx.fillText(ASSISTANT.url, 146, 79);
    // Icônes d'extensions.
    ctx.fillStyle = '#3a3f4a';
    rr(ctx, 1170, 64, 30, 30, 7);
    ctx.fill();
    if (s.installed > 0) {
      ctx.globalAlpha = s.installed;
      rr(ctx, 1120, 62, 36, 34, 8);
      ctx.fillStyle = 'rgba(154, 215, 255, 0.16)';
      ctx.fill();
      archIcon(ctx, 1138, 78, 26, C.mask);
      if (s.replace > 0.5) {
        ctx.fillStyle = C.mask;
        ctx.beginPath();
        ctx.arc(1153, 66, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0c1220';
        ctx.font = `700 12px ${FONTS.body}`;
        ctx.textAlign = 'center';
        ctx.fillText('5', 1153, 67);
        ctx.textAlign = 'left';
      }
      ctx.globalAlpha = 1;
    }
  }

  drawSidebar() {
    const ctx = this.ctx;
    ctx.fillStyle = C.side;
    ctx.fillRect(0, 104, 210, H - 104);
    rr(ctx, 18, 124, 174, 40, 10);
    ctx.fillStyle = '#1e2229';
    ctx.fill();
    ctx.fillStyle = C.text;
    ctx.font = `500 18px ${FONTS.body}`;
    ctx.fillText('+ Nouvelle discussion', 32, 145);
    ctx.fillStyle = '#262a32';
    for (let i = 0; i < 6; i++) {
      rr(ctx, 22, 196 + i * 40, 120 + ((i * 37) % 50), 12, 6);
      ctx.fill();
    }
  }

  // Bloc du message de Thomas : invite + fiche collée.
  layoutMessage(s) {
    const lines = [];
    const n = Math.floor(PROMPT.length * s.typed);
    lines.push({ kind: 'prompt', text: PROMPT.slice(0, n) });
    if (s.paste > 0) {
      lines.push({ kind: 'cardTitle' });
      for (const row of DOSSIER.rows) lines.push({ kind: 'row', row });
      lines.push({ kind: 'note', text: DOSSIER.note });
    }
    return lines;
  }

  drawMessage(x, y, w, s, caret, alpha) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    const lines = this.layoutMessage(s);
    const pad = 24;
    let h = pad * 2 + 34;
    if (s.paste > 0) h += 56 + DOSSIER.rows.length * 40 + 44;
    // Bulle
    rr(ctx, x, y, w, h, 20);
    ctx.fillStyle = C.bubble;
    ctx.fill();
    let cy = y + pad + 17;
    ctx.textBaseline = 'middle';
    ctx.font = `400 25px ${FONTS.body}`;
    ctx.fillStyle = C.text;
    ctx.fillText(lines[0].text, x + pad, cy);
    if (caret) {
      const tw = ctx.measureText(lines[0].text).width;
      ctx.fillRect(x + pad + tw + 3, cy - 14, 2, 28);
    }
    if (s.paste > 0) {
      ctx.globalAlpha = alpha * s.paste;
      cy += 34;
      const cx = x + pad;
      const cw = w - pad * 2;
      const ch = 40 + DOSSIER.rows.length * 40 + 44;
      rr(ctx, cx, cy, cw, ch, 12);
      ctx.fillStyle = C.card;
      ctx.fill();
      ctx.strokeStyle = '#3a404c';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = `600 17px ${FONTS.mono}`;
      ctx.fillStyle = C.stamp;
      ctx.fillText(DOSSIER.title.toUpperCase(), cx + 18, cy + 26);
      let ry = cy + 66;
      for (const row of DOSSIER.rows) {
        ctx.font = `500 19px ${FONTS.body}`;
        ctx.fillStyle = C.soft;
        ctx.fillText(row.k, cx + 18, ry);
        this.drawValue(cx + 150, ry, row, s, 22, alpha * s.paste);
        ry += 40;
      }
      ctx.font = `400 19px ${FONTS.body}`;
      ctx.fillStyle = C.soft;
      ctx.globalAlpha = alpha * s.paste;
      ctx.fillText(DOSSIER.note, cx + 18, ry + 2);
    }
    ctx.restore();
    return h;
  }

  // Valeur sensible : en clair, surlignée, puis remplacée par son étiquette.
  drawValue(x, y, row, s, size, alpha) {
    const ctx = this.ctx;
    const rep = s.replace;
    ctx.save();
    ctx.font = `500 ${size}px ${FONTS.body}`;
    const wClear = ctx.measureText(row.clear).width;
    if (rep < 1) {
      ctx.globalAlpha = alpha * (1 - rep);
      if (s.highlight > 0) {
        rr(ctx, x - 8, y - size * 0.75, wClear + 16, size * 1.5, 6);
        ctx.fillStyle = `rgba(154, 215, 255, ${0.14 * s.highlight})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(154, 215, 255, ${0.8 * s.highlight})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = C.text;
      ctx.fillText(row.clear, x, y);
    }
    if (rep > 0) {
      ctx.globalAlpha = alpha * rep;
      ctx.font = `600 ${size - 3}px ${FONTS.mono}`;
      const wm = ctx.measureText(row.mask).width;
      rr(ctx, x - 8, y - size * 0.72, wm + 16, size * 1.44, 6);
      ctx.fillStyle = 'rgba(154, 215, 255, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(154, 215, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = C.mask;
      ctx.fillText(row.mask, x, y + 1);
    }
    ctx.restore();
  }

  drawReply(x, y, s, dots) {
    const ctx = this.ctx;
    // Avatar de l'assistant : son logo, ou un disque neutre.
    ctx.beginPath();
    ctx.arc(x + 18, y + 18, 18, 0, Math.PI * 2);
    if (SHOW_BRAND) {
      ctx.fillStyle = '#f4f2ee';
      ctx.fill();
      drawAssistantLogo(ctx, x + 18, y + 18, 24, '#14161b');
    } else {
      const g = ctx.createLinearGradient(x, y, x + 36, y + 36);
      g.addColorStop(0, '#6d7b92');
      g.addColorStop(1, '#3c465a');
      ctx.fillStyle = g;
      ctx.fill();
    }
    const tx = x + 56;
    if (s.reply <= 0) {
      if (dots !== undefined && s.thinking) {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i === dots ? C.text : C.faint;
          ctx.beginPath();
          ctx.arc(tx + 10 + i * 20, y + 18, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return 40;
    }
    let budget = Math.floor(REPLY_CHARS * s.reply);
    let cy = y + 18;
    const lh = 38;
    const masked = s.phase === 'B' && s.restore < 0.5;
    const glow = s.phase === 'B' ? Math.sin(Math.min(1, s.restore) * Math.PI) : 0;
    ctx.textBaseline = 'middle';
    for (const line of REPLY) {
      let cx = tx;
      for (const seg of line) {
        if (budget <= 0) break;
        if (seg.t !== undefined) {
          const txt = seg.t.slice(0, budget);
          budget -= seg.t.length;
          ctx.font = `${seg.b ? 600 : 400} 24px ${FONTS.body}`;
          ctx.fillStyle = C.text;
          ctx.fillText(txt, cx, cy);
          cx += ctx.measureText(txt).width;
        } else {
          const v = seg.v;
          budget -= v.clear.length;
          if (masked) {
            ctx.font = `600 21px ${FONTS.mono}`;
            const wm = ctx.measureText(v.mask).width;
            rr(ctx, cx + 2, cy - 16, wm + 14, 32, 6);
            ctx.fillStyle = 'rgba(154, 215, 255, 0.16)';
            ctx.fill();
            ctx.fillStyle = C.mask;
            ctx.fillText(v.mask, cx + 9, cy + 1);
            cx += wm + 20;
          } else {
            ctx.font = `500 24px ${FONTS.body}`;
            const wc = ctx.measureText(v.clear).width;
            if (s.phase === 'B') {
              // Remis en clair par Poterne : soulignement ambre.
              ctx.fillStyle = `rgba(255, 179, 92, ${0.16 + 0.3 * glow})`;
              rr(ctx, cx - 4, cy - 17, wc + 8, 34, 6);
              ctx.fill();
              ctx.fillStyle = C.clear;
              ctx.fillRect(cx, cy + 15, wc, 2);
            }
            ctx.fillStyle = s.phase === 'B' ? '#ffe2bd' : C.text;
            ctx.fillText(v.clear, cx, cy);
            cx += wc;
          }
        }
      }
      budget -= 1;
      cy += line.length ? lh : lh * 0.55;
      if (budget <= 0) break;
    }
    return cy - y;
  }

  drawConversation(s, caret, dots) {
    const ctx = this.ctx;
    const x0 = 250;
    const w = 990;
    // Pendant la saisie : le message est dans la zone de saisie, en bas.
    const msgW = 760;
    const draftH = 24 * 2 + 34 + (s.paste > 0 ? 56 + DOSSIER.rows.length * 40 + 44 : 0);
    const draftY = H - 36 - draftH;
    const sentY = 128;
    const e = s.send * s.send * (3 - 2 * s.send);
    // Défilement quand la réponse s'allonge.
    const scrollUp = s.reply > 0 ? Math.min(1, s.reply * 2.2) * 300 : 0;
    const my = draftY + (sentY - draftY) * e - scrollUp;
    const mx = x0 + w - msgW;
    if (s.power <= 0.01) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(210, 104, W - 210, H - 104);
    ctx.clip();
    if (s.typed > 0 || s.paste > 0) {
      if (e < 1) {
        // Cadre de la zone de saisie.
        ctx.globalAlpha = 1 - e;
        rr(ctx, mx - 10, draftY - 10, msgW + 20, draftH + 20, 24);
        ctx.strokeStyle = '#3a404c';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const h = this.drawMessage(mx, my, msgW, s, caret, 1);
      if (s.phase === 'B' && s.replace > 0 && e < 1) this.drawPoterneBar(mx, draftY - 72, msgW, s.replace * (1 - e));
      if (e > 0.98) this.drawReply(x0, my + h + 34, s, dots);
    } else {
      // Zone de saisie vide.
      rr(ctx, 360, H - 96, 760, 62, 24);
      ctx.strokeStyle = '#3a404c';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = C.faint;
      ctx.font = `400 22px ${FONTS.body}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(ASSISTANT.placeholder, 388, H - 65);
      const hasLogo = drawAssistantLogo(ctx, 740, 300, 64, C.text);
      ctx.fillStyle = C.soft;
      ctx.font = `300 44px ${FONTS.display}`;
      ctx.textAlign = 'center';
      ctx.fillText('Que voulez-vous faire ?', 740, hasLogo ? 400 : 380);
      ctx.textAlign = 'left';
    }
    ctx.restore();
    // Écran éteint ou qui s'allume.
    if (s.power < 1) {
      ctx.fillStyle = `rgba(0,0,0,${1 - s.power})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawPoterneBar(x, y, w, a) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = a;
    rr(ctx, x, y, w, 54, 14);
    ctx.fillStyle = 'rgba(16, 32, 52, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(154, 215, 255, 0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    archIcon(ctx, x + 30, y + 27, 26, C.mask);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.mask;
    ctx.font = `600 19px ${FONTS.body}`;
    ctx.fillText(`${NAME} · 5 données remplacées sur cet ordinateur`, x + 56, y + 20);
    ctx.fillStyle = C.soft;
    ctx.font = `400 16px ${FONTS.body}`;
    ctx.fillText('Relisez avant d’envoyer. Les PDF et les images ne sont pas masqués.', x + 56, y + 40);
    ctx.restore();
  }

  drawModal(s) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = s.modal;
    ctx.fillStyle = 'rgba(5, 7, 10, 0.6)';
    ctx.fillRect(0, 104, W, H - 104);
    const x = 360;
    const y = 220;
    const w = 560;
    const h = 330;
    rr(ctx, x, y, w, h, 18);
    ctx.fillStyle = '#20242c';
    ctx.fill();
    ctx.strokeStyle = '#3a404c';
    ctx.lineWidth = 2;
    ctx.stroke();
    rr(ctx, x + 36, y + 36, 72, 72, 16);
    ctx.fillStyle = 'rgba(154, 215, 255, 0.14)';
    ctx.fill();
    archIcon(ctx, x + 72, y + 74, 48, C.mask);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.text;
    ctx.font = `600 30px ${FONTS.body}`;
    ctx.fillText(`Ajouter « ${NAME} » ?`, x + 130, y + 60);
    ctx.fillStyle = C.soft;
    ctx.font = `400 19px ${FONTS.body}`;
    ctx.fillText('Extension pour Chrome sur ordinateur', x + 130, y + 94);
    ctx.fillStyle = C.text;
    ctx.font = `400 21px ${FONTS.body}`;
    ctx.fillText('Remplace sur cet ordinateur les données', x + 36, y + 160);
    ctx.fillText('qu’elle reconnaît, avant l’envoi.', x + 36, y + 190);
    // Boutons.
    rr(ctx, x + w - 330, y + h - 80, 130, 50, 12);
    ctx.strokeStyle = '#3a404c';
    ctx.stroke();
    ctx.fillStyle = C.soft;
    ctx.font = `500 19px ${FONTS.body}`;
    ctx.fillText('Annuler', x + w - 300, y + h - 55);
    rr(ctx, x + w - 186, y + h - 80, 150, 50, 12);
    ctx.fillStyle = s.pressed ? '#6fb8e6' : C.mask;
    ctx.fill();
    ctx.fillStyle = '#0b1420';
    ctx.font = `600 19px ${FONTS.body}`;
    ctx.fillText('Ajouter', x + w - 146, y + h - 55);
    ctx.restore();
  }

  drawToast(a) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = a;
    rr(ctx, 790, 114, 460, 64, 14);
    ctx.fillStyle = '#20242c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(154, 215, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    archIcon(ctx, 826, 146, 28, C.mask);
    ctx.fillStyle = C.text;
    ctx.font = `500 20px ${FONTS.body}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`${NAME} est installée`, 856, 136);
    ctx.fillStyle = C.soft;
    ctx.font = `400 16px ${FONTS.body}`;
    ctx.fillText('Son icône est à droite de la barre d’adresse.', 856, 160);
    ctx.restore();
  }
}
