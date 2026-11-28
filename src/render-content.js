// Rendu HTML des panneaux de texte. Appelé au build par vite.config.js,
// pour que le texte soit dans la page même sans JavaScript ni WebGL.

import { NAME } from './config.js';
import { STEPS, LIMITS, OFFERS, MILESTONES, FOOTER } from './content.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderStep(step, i) {
  const h = step.hero ? 'h1' : 'h2';
  const parts = [];
  parts.push(`<p class="eyebrow"><span class="eyebrow__num">${String(i).padStart(2, '0')}</span>${esc(step.eyebrow)}</p>`);

  if (step.hero) {
    parts.push(
      `<${h} class="wordmark" id="step-${i}-title" data-name="${esc(NAME)}">` +
        `<span class="wordmark__mask" aria-hidden="true">[NOM_1]</span>` +
        `<span class="wordmark__clear">${esc(NAME)}</span>` +
        `</${h}>`,
    );
  } else {
    parts.push(`<${h} class="step__title" id="step-${i}-title">${esc(step.title)}</${h}>`);
  }

  for (const p of step.body ?? []) parts.push(`<p class="${step.hero ? 'lead' : 'body'}">${p}</p>`);

  if (step.steps) {
    parts.push(`<ol class="howto">${step.steps.map((s) => `<li><span>${s}</span></li>`).join('')}</ol>`);
  }

  if (step.chips) {
    parts.push(`<ul class="chips" aria-label="Types de données repérées">${step.chips.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`);
  }

  if (step.offers) {
    parts.push(
      `<ul class="offers">${OFFERS.map(
        (o) => `<li class="offer offer--${o.id}"><span class="offer__name">${esc(o.name)}</span><span class="offer__line">${esc(o.line)}</span></li>`,
      ).join('')}</ul>`,
    );
  }

  if (step.note) parts.push(`<p class="note">${esc(step.note)}</p>`);

  if (step.milestones) {
    parts.push(
      `<ol class="road">${MILESTONES.map(
        (m, k) =>
          `<li class="road__item${k === 0 ? ' is-current' : ''}"><span class="road__title">${esc(m.title)}</span><span class="road__status">${esc(m.status)}</span></li>`,
      ).join('')}</ol>`,
    );
  }

  if (step.limit) parts.push(`<p class="limit"><span class="limit__tag">Limite</span>${esc(step.limit)}</p>`);

  if (step.install) {
    parts.push(
      `<div class="install">` +
        `<button type="button" class="install__btn" id="install-btn" disabled aria-describedby="install-note">Ajouter à Chrome</button>` +
        `<span class="install__note" id="install-note">Bientôt. Le bouton s’activera quand l’extension existera.</span>` +
        `</div>`,
    );
  }

  if (step.limits) {
    parts.push(
      `<div class="limits"><p class="limits__title">Ses limites, dès le départ</p><ul>${LIMITS.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>`,
    );
    parts.push(`<footer class="credits"><p>${esc(FOOTER.credit)}</p><p>${esc(FOOTER.privacy)}</p></footer>`);
  }

  if (step.hint) parts.push(`<p class="hint" aria-hidden="true"><span class="hint__line"></span>${esc(step.hint)}</p>`);

  return (
    `<section class="step${step.hero ? ' step--hero' : ''}" id="${step.id}" data-step="${i}" aria-labelledby="step-${i}-title">` +
    `<div class="step__inner">${parts.join('')}</div>` +
    `</section>`
  );
}

export function renderSteps(steps = STEPS) {
  return steps.map(renderStep).join('\n');
}

export function renderRail(steps = STEPS) {
  return steps.map(
    (s, i) =>
      `<li><a class="rail__item" href="#${s.id}" data-goto="${i}"><span class="rail__tick" aria-hidden="true"></span><span class="rail__label">${esc(s.nav)}</span></a></li>`,
  ).join('');
}
