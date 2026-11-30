// Produit une page autonome (CSS, JS et polices inclus) à partir du build
// « artifact », pour un aperçu hébergé en un seul fichier.
// Usage : node scripts/inline-artifact.mjs <dossier> <page> <sortie>
//   npm run build:artifact     →  dist-artifact/poterne.html
//   npm run build:artifact:v2  →  dist-artifact-v2/poterne-v2.html

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [dir = 'dist-artifact', pagePath = 'index.html', outName = 'poterne.html', titleOverride] = process.argv.slice(2);
const pageDir = join(dir, dirname(pagePath));
let html = readFileSync(join(dir, pagePath), 'utf8');

html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => {
  const css = readFileSync(join(pageDir, href), 'utf8');
  return `<style>\n${css}\n</style>`;
});
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
  const js = readFileSync(join(pageDir, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});

// La page hôte fournit doctype, html, head, body et la balise viewport.
const title = titleOverride ? `<title>${titleOverride}</title>` : html.match(/<title>[\s\S]*?<\/title>/)[0];
const styles = [...html.matchAll(/<style>[\s\S]*?<\/style>/g)].map((m) => m[0]).join('\n');
const headScripts = [...html.match(/<head>([\s\S]*?)<\/head>/)[1].matchAll(/<script(?![^>]*type="module")[\s\S]*?<\/script>/g)].map((m) => m[0]);
const moduleScripts = [...html.matchAll(/<script type="module">[\s\S]*?<\/script>/g)].map((m) => m[0]);
let body = html.match(/<body>([\s\S]*?)<\/body>/)[1];
body = body.replace(/<script type="module">[\s\S]*?<\/script>/g, '');

const out = [
  title,
  '<meta name="claude:viewport-fit-sides" content="cover">',
  styles,
  ...headScripts,
  body.trim(),
  ...moduleScripts,
].join('\n');

writeFileSync(join(dir, outName), out);
console.log(`${join(dir, outName)} : ${(out.length / 1024).toFixed(0)} Ko`);
