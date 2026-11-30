// Plans de la vidéo : étape du site, durée, texte à l'écran.
// Règles de contenu de CLAUDE.md : pas de « anonyme », « conforme au RGPD », « sécurisé »,
// « audité », « rien ne peut fuiter » ; limites montrées ; aucun chiffre ; pas d'installation promise.

export const FPS = 30;
const MOVE = 1.3; // durée d'un déplacement de caméra entre deux étapes (s)

const nom = (t) => `<span class="clear">${t}</span>`;
const eti = (t) => `<span class="mask">${t}</span>`;

export const PLANS = [
  { step: 0, hold: 4.2, eyebrow: 'Mardi soir', tone: 'clear',
    title: 'Thomas doit encore répondre à une cliente.' },
  { step: 1, hold: 4.6, eyebrow: 'Sans Poterne', tone: 'clear',
    title: 'Il colle sa fiche dans un assistant IA.',
    body: ['Nom, e-mail, téléphone, adresse, IBAN : tout est dans le message.'] },
  { step: 2, hold: 3.8, eyebrow: 'Sans Poterne', tone: 'clear',
    title: 'Le mail est parfait. La fiche est partie avec.' },
  { step: 3, hold: 5, eyebrow: 'Sans Poterne', tone: 'clear',
    title: 'Les données arrivent en clair sur les serveurs du service.',
    body: ['Un message envoyé ne se rappelle pas.'] },
  { step: 4, hold: 3.6, eyebrow: 'Avec Poterne', tone: 'mask',
    title: 'Même soirée, même dossier. Cette fois, avec Poterne.',
    body: ['Une extension pour Chrome sur ordinateur.'] },
  { step: 5, hold: 5.2, eyebrow: 'Avant l’envoi', tone: 'mask',
    title: 'Elle remplace sur l’ordinateur les données qu’elle reconnaît.',
    body: [`${nom('Marie Lefèvre')} → ${eti('[NOM_1]')}`] },
  { step: 6, hold: 4.8, eyebrow: 'Ce qui part', tone: 'mask',
    title: 'L’assistant ne reçoit que des étiquettes.',
    body: ['La table de correspondance reste sur l’ordinateur.'] },
  { step: 7, hold: 4.6, eyebrow: 'Le retour', tone: 'clear',
    title: 'La réponse revient en clair, à l’écran.',
    body: ['Thomas relit son mail et l’envoie.'] },
  { step: 8, hold: 6.4, kind: 'carton', eyebrow: 'Ses limites, dès le départ', tone: 'clear',
    title: 'À savoir avant de l’essayer',
    list: [
      'Elle peut rater une donnée : on relit avant d’envoyer.',
      'C’est de la pseudonymisation : le reste du texte part tel quel.',
      'Les PDF et les images ne sont pas masqués.',
      'Chrome sur ordinateur seulement.',
    ] },
  { step: 8, hold: 7.4, kind: 'fin', logo: true, eyebrow: 'Prototype', tone: 'mask',
    title: 'Poterne',
    body: [
      'Fonctionne aujourd’hui avec ChatGPT.<br>Claude, Gemini et Le Chat sont en préparation.',
      '<strong>Je cherche des testeurs : écrivez-moi.</strong>',
    ],
    foot: 'Esteban Baigts · Elixyre<br><span class="small">Histoire et personnages fictifs.</span>' },
];

// Frise : chaque plan = déplacement (si l'étape change) puis maintien.
const segs = [];
let t = 0;
let prev = PLANS[0].step;
for (const p of PLANS) {
  if (p.step !== prev) {
    segs.push({ t0: t, t1: t + MOVE, p0: prev, p1: p.step });
    t += MOVE;
  }
  p.t0 = t;
  p.t1 = t + p.hold;
  segs.push({ t0: t, t1: t + p.hold, p0: p.step, p1: p.step });
  t += p.hold;
  prev = p.step;
}

const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export const timeline = {
  duration: t,
  progressAt(time) {
    const s = segs.find((g) => time < g.t1) ?? segs[segs.length - 1];
    return s.p0 + (s.p1 - s.p0) * ease(clamp01((time - s.t0) / (s.t1 - s.t0)));
  },
};

// Opacité de chaque texte et assombrissement de la scène à l'instant t.
const FADE_IN = 0.45;
const FADE_OUT = 0.35;
export function captionAt(time) {
  const caps = PLANS.map((p, i) => {
    const start = p.t0 + (i === 0 ? 0.3 : 0.15);
    const last = i === PLANS.length - 1;
    const a = clamp01((time - start) / FADE_IN);
    const b = last ? 1 : clamp01((p.t1 - time) / FADE_OUT);
    return +Math.min(a, b).toFixed(3);
  });
  const c = PLANS.findIndex((p) => p.kind === 'carton');
  let dim = clamp01((time - PLANS[c].t0) / 0.6) * 0.72;
  // Fondu au noir quand la caméra passe derrière Thomas (3 → 4 et 7 → 8).
  for (const g of segs) {
    if (g.p0 === g.p1 || g.p1 - g.p0 !== 1 || ![3, 7].includes(g.p0) || time < g.t0 || time > g.t1) continue;
    const x = (time - g.t0) / (g.t1 - g.t0);
    dim = Math.max(dim, Math.sin(Math.PI * x) ** 0.6 * 0.95);
  }
  return { caps, dim: +dim.toFixed(3) };
}
