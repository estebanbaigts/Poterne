import { describe, expect, it } from 'vitest';
import { MappingTable, mask } from '@poterne/moteur';
import { processMessage } from '../../src/content/restore.ts';
import { readComposer, writeComposer } from '../../src/content/composer.ts';
import { siteForUrl } from '../../src/shared/brand.ts';

function message(html: string): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
}

describe('remise en clair à l’affichage', () => {
  const table = new MappingTable();
  mask('Marie Lefèvre, FR76 3000 6000 0112 3456 7890 189', table);

  it('remplace les étiquettes connues dans une réponse, sans toucher à la structure', () => {
    const el = message('<p>Bonjour <strong>[NOM_1]</strong>,</p><p>compte [IBAN_1], dossier [NOM_7].</p>');
    const strong = el.querySelector('strong');
    const r = processMessage(el, 'assistant', table, new WeakMap());
    expect(el.textContent).toBe('Bonjour Marie Lefèvre,compte FR76 3000 6000 0112 3456 7890 189, dossier [NOM_7].');
    expect(el.querySelector('strong')).toBe(strong);
    expect(r.clear).toHaveLength(2);
  });

  it('ne réécrit pas deux fois le même nœud', () => {
    const el = message('<p>[NOM_1]</p>');
    const memo = new WeakMap();
    processMessage(el, 'assistant', table, memo);
    const again = processMessage(el, 'assistant', table, memo);
    expect(el.textContent).toBe('Marie Lefèvre');
    expect(again.clear).toHaveLength(1);
  });

  it('laisse les étiquettes dans les messages envoyés et les signale', () => {
    const el = message('<p>Écris à [NOM_1] et [TEL_4]</p>');
    const r = processMessage(el, 'user', table, new WeakMap());
    expect(el.textContent).toBe('Écris à [NOM_1] et [TEL_4]');
    expect(r.labels).toHaveLength(1);
  });
});

describe('zone de saisie', () => {
  it('textarea : lecture et écriture', async () => {
    const ta = document.createElement('textarea');
    document.body.appendChild(ta);
    let inputs = 0;
    ta.addEventListener('input', () => inputs++);
    ta.value = 'Écris à Marie Lefèvre';
    expect(readComposer(ta)).toBe('Écris à Marie Lefèvre');
    expect(await writeComposer(ta, 'Écris à [NOM_1]')).toBe(true);
    expect(ta.value).toBe('Écris à [NOM_1]');
    expect(inputs).toBe(1);
  });
});

describe('sites', () => {
  it('reconnaît les adresses prises en charge', () => {
    expect(siteForUrl('https://chatgpt.com/c/123')?.id).toBe('chatgpt');
    expect(siteForUrl('https://chat.openai.com/')?.id).toBe('chatgpt');
    expect(siteForUrl('https://claude.ai/new')?.status).toBe('prévu');
    expect(siteForUrl('https://example.com/')).toBeUndefined();
  });
});
