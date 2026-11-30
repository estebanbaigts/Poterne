// Build de l'extension dans dist/ : scripts (esbuild), pages, icônes et
// manifest généré (nom pris dans marque.json, sites dans sites.json).
// Usage : node scripts/build.mjs [--watch] [--e2e]
// --e2e : build des tests de bout en bout, dans dist-e2e/. Seule différence :
// le bandeau est dans un Shadow DOM ouvert, pour que les tests puissent en
// lire le texte et cliquer sur ses boutons. Ce build n'est jamais publié.

import * as esbuild from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const watch = process.argv.includes('--watch');
const e2e = process.argv.includes('--e2e');
const out = join(root, e2e ? 'dist-e2e' : 'dist');

const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));
const marque = await readJson(join(root, '..', 'marque.json'));
const pkg = await readJson(join(root, 'package.json'));
const sites = await readJson(join(root, 'src/shared/sites.json'));

const ICONS = { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' };

function manifest() {
  const active = sites.filter((s) => s.status === 'actif' && s.script);
  const description = `Remplace en local les données sensibles qu’elle reconnaît avant l’envoi à ${active
    .map((s) => s.name)
    .join(', ')}, puis les remet en clair dans la réponse.`;
  if (description.length > 132) throw new Error(`Description du manifest trop longue (${description.length} > 132).`);
  return {
    manifest_version: 3,
    name: marque.nom,
    short_name: marque.nom,
    version: pkg.version,
    description,
    minimum_chrome_version: '120',
    permissions: ['storage', 'activeTab'],
    background: { service_worker: 'background.js', type: 'module' },
    content_scripts: active.map((s) => ({ matches: s.matches, js: [s.script], run_at: 'document_idle' })),
    action: { default_title: marque.nom, default_popup: 'popup.html', default_icon: ICONS },
    options_ui: { page: 'options.html', open_in_tab: true },
    icons: ICONS,
  };
}

async function copyStatic() {
  await mkdir(join(out, 'icons'), { recursive: true });
  await cp(join(root, 'icons'), join(out, 'icons'), { recursive: true, filter: (p) => !p.endsWith('.svg') });
  for (const f of ['popup/popup.html', 'options/options.html', 'ui/ui.css']) {
    await cp(join(root, 'src', f), join(out, f.split('/').pop()));
  }
  await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest(), null, 2) + '\n');
}

const common = {
  bundle: true,
  target: 'chrome120',
  charset: 'utf8',
  legalComments: 'none',
  // Code lisible : l'extension est open source et relue par le Chrome Web Store.
  minify: false,
  sourcemap: watch ? 'inline' : false,
  logLevel: 'warning',
  define: { __E2E__: JSON.stringify(e2e) },
};

const builds = [
  { entryPoints: { background: join(root, 'src/background/index.ts') }, format: 'esm' },
  { entryPoints: { 'content-chatgpt': join(root, 'src/content/chatgpt.entry.ts') }, format: 'iife' },
  { entryPoints: { popup: join(root, 'src/popup/popup.ts') }, format: 'iife' },
  { entryPoints: { options: join(root, 'src/options/options.ts') }, format: 'iife' },
].map((b) => ({ ...common, ...b, outdir: out }));

await rm(out, { recursive: true, force: true });
await copyStatic();

if (watch) {
  const contexts = await Promise.all(builds.map((b) => esbuild.context(b)));
  await Promise.all(contexts.map((c) => c.watch()));
  console.log('Extension : surveillance de src/ (dist/ se met à jour).');
} else {
  await Promise.all(builds.map((b) => esbuild.build(b)));
  console.log(`Extension ${marque.nom} ${pkg.version} construite dans ${out}`);
}
