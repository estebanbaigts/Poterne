// Les règles de contenu du site valent aussi pour l'extension : on relit
// tous les textes de l'interface (sources et pages).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FORBIDDEN } from '../../../site/src/content.js';
import { LIMITS } from '../../src/shared/brand.ts';

const src = join(dirname(fileURLToPath(import.meta.url)), '../../src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|html|json)$/.test(n) ? [p] : [];
  });
}

// Les commentaires de code peuvent citer les mots interdits (pour les
// interdire) ; seules les chaînes et le HTML comptent.
function userText(path: string): string {
  const raw = readFileSync(path, 'utf8');
  if (path.endsWith('.html')) return raw.replace(/<!--[\s\S]*?-->/g, '');
  return raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

describe('textes de l’extension', () => {
  it.each(files(src).map((f) => [f.slice(src.length + 1), f]))('%s : aucun mot interdit', (_name, path) => {
    const text = userText(path);
    for (const re of FORBIDDEN) expect(text).not.toMatch(re);
  });

  it('les limites sont rappelées', () => {
    const all = LIMITS.join(' ');
    expect(all).toMatch(/rater une donnée/);
    expect(all).toMatch(/pseudonymisation/);
    expect(all).toMatch(/PDF et les images/);
    expect(all).toMatch(/Chrome sur ordinateur/);
  });
});
