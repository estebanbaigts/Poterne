// Règles de contenu du cahier des charges V1, vérifiées sur les textes du site.
// Lancer : npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAME, STEP_COUNT } from '../src/config.js';
import { FOOTER, FORBIDDEN, LIMITS, META, MILESTONES, OFFERS, STEPS } from '../src/content.js';
import { renderRail, renderSteps } from '../src/render-content.js';
import { DOSSIER, PROMPT, STEPS_V2 } from '../src/v2/content.js';

const html = renderSteps() + renderRail();
const text = html.replace(/<[^>]+>/g, ' ');
const allText = [text, FOOTER.credit, FOOTER.privacy, META.title, META.description].join('\n');

test('huit étapes, dans l’ordre prévu', () => {
  assert.equal(STEPS.length, STEP_COUNT);
  assert.deepEqual(
    STEPS.map((s) => s.id),
    ['accueil', 'probleme', 'fonctionnement', 'reperes', 'moteur', 'chez-vous', 'chemin', 'etat'],
  );
});

test('aucun mot interdit (anonyme, RGPD, fuiter, sécurisé, audité)', () => {
  for (const re of FORBIDDEN) {
    assert.ok(!re.test(allText), `mot interdit trouvé : ${re}`);
  }
});

test('le nom vient de la constante NAME', () => {
  assert.ok(text.includes(NAME));
  assert.equal(META.title, NAME);
});

test('les limites sont montrées', () => {
  const lim = LIMITS.join(' ');
  assert.match(lim, /rater une donnée/);
  assert.match(lim, /pseudonymisation/);
  assert.match(lim, /PDF et les images ne sont pas masqués/);
  assert.match(lim, /Chrome sur ordinateur seulement/);
  assert.match(lim, /Quatre sites/);
  // Elles figurent dans la page, pas seulement dans les données.
  for (const l of LIMITS) assert.ok(text.includes(l.replace(/&/g, '&amp;')), `limite absente de la page : ${l}`);
  // Et à côté des promesses : étape « ce qu'elle repère » et « chez vous ».
  assert.ok(STEPS.find((s) => s.id === 'reperes').limit);
  assert.ok(STEPS.find((s) => s.id === 'chez-vous').limit);
});

test('aucun chiffre sans source', () => {
  // Les exemples fictifs (jetons) et les noms de licence ne sont pas des chiffres.
  const strip = (s) =>
    s
      .replace(/<span class="tok[^"]*">[^<]*<\/span>/g, '')
      .replace(/Apache-2\.0|AGPL-3\.0/g, '');
  const fields = [];
  for (const s of STEPS) {
    fields.push(s.eyebrow, s.title, s.limit ?? '', s.note ?? '', ...(s.body ?? []), ...(s.steps ?? []), ...(s.chips ?? []));
  }
  fields.push(...LIMITS, ...OFFERS.map((o) => o.name + ' ' + o.line), ...MILESTONES.map((m) => m.title + ' ' + m.status));
  fields.push(FOOTER.credit, FOOTER.privacy, META.description);
  for (const f of fields) assert.ok(!/\d/.test(strip(f)), `chiffre trouvé : « ${f} »`);
});

test('le bouton d’installation est désactivé', () => {
  const btn = html.match(/<button[^>]*install__btn[^>]*>/);
  assert.ok(btn, 'bouton absent');
  assert.match(btn[0], /\sdisabled[\s>]/);
});

test('chaque étape a un titre relié à sa section', () => {
  STEPS.forEach((s, i) => {
    assert.ok(html.includes(`id="${s.id}" data-step="${i}" aria-labelledby="step-${i}-title"`));
    assert.ok(html.includes(`id="step-${i}-title"`));
  });
});

// ---------- Version 2 : l'histoire de Thomas ----------

const html2 = renderSteps(STEPS_V2) + renderRail(STEPS_V2);
const text2 = html2.replace(/<[^>]+>/g, ' ');

test('v2 : neuf étapes, de la demande au retour', () => {
  assert.deepEqual(
    STEPS_V2.map((s) => s.id),
    ['accueil', 'demande', 'reponse', 'depart', 'installation', 'remplacement', 'etiquettes', 'retour', 'etat'],
  );
});

test('v2 : aucun mot interdit, y compris sur l’écran simulé', () => {
  const screenText = [PROMPT, DOSSIER.title, DOSSIER.note, ...DOSSIER.rows.map((r) => r.k)].join(' ');
  for (const re of FORBIDDEN) {
    assert.ok(!re.test(text2), `mot interdit dans la v2 : ${re}`);
    assert.ok(!re.test(screenText), `mot interdit sur l’écran : ${re}`);
  }
});

test('v2 : limites montrées à côté des promesses et en fin de page', () => {
  assert.ok(STEPS_V2.find((s) => s.id === 'remplacement').limit.includes('PDF'));
  assert.ok(STEPS_V2.find((s) => s.id === 'etiquettes').limit.includes('pseudonymisation'));
  for (const l of LIMITS) assert.ok(text2.includes(l), `limite absente de la v2 : ${l}`);
});

test('v2 : aucun chiffre sans source', () => {
  const strip = (s) => s.replace(/<span class="tok[^"]*">[^<]*<\/span>/g, '').replace(/Apache-2\.0|AGPL-3\.0/g, '');
  for (const s of STEPS_V2) {
    for (const f of [s.eyebrow, s.title, s.limit ?? '', ...(s.body ?? [])]) assert.ok(!/\d/.test(strip(f)), `chiffre trouvé : « ${f} »`);
  }
});

test('v2 : le bouton d’installation est désactivé', () => {
  const btn = html2.match(/<button[^>]*install__btn[^>]*>/);
  assert.ok(btn);
  assert.match(btn[0], /\sdisabled[\s>]/);
});
