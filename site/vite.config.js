import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vite';
import { renderSteps, renderRail } from './src/render-content.js';
import { META } from './src/content.js';
import { STEPS_V2 } from './src/v2/content.js';

// Injecte les panneaux de texte dans chaque page au build et en dev :
// la page reste lisible sans JavaScript et sans WebGL.
function prerenderContent() {
  return {
    name: 'poterne-prerender',
    transformIndexHtml(html, ctx) {
      const v2 = (ctx.filename || ctx.path || '').replace(/\\/g, '/').includes('/v2/');
      const steps = v2 ? STEPS_V2 : undefined;
      return html
        .replace('<!--STEPS-->', renderSteps(steps))
        .replace('<!--RAIL-->', renderRail(steps))
        .replaceAll('%TITLE%', META.title)
        .replaceAll('%DESCRIPTION%', META.description);
    },
  };
}

// Modes : (défaut) les deux pages ; « artifact » et « artifact-v2 » : une
// seule page, tout en un fichier (polices incluses).
const INPUTS = {
  artifact: { main: 'index.html' },
  'artifact-v2': { v2: 'v2/index.html' },
};

// Les polices sont dans le node_modules commun aux espaces de travail.
const nodeModules = join(dirname(createRequire(import.meta.url).resolve('@fontsource/spectral/package.json')), '..', '..');

export default defineConfig(({ mode }) => {
  const single = mode in INPUTS;
  return {
    base: './',
    plugins: [prerenderContent()],
    resolve: {
      alias: [
        { find: /^@fontsource-variable\//, replacement: `${nodeModules}/@fontsource-variable/` },
        { find: /^@fontsource\//, replacement: `${nodeModules}/@fontsource/` },
      ],
    },
    build: {
      target: 'es2020',
      modulePreload: false,
      assetsInlineLimit: single ? 100_000_000 : 4096,
      cssCodeSplit: false,
      chunkSizeWarningLimit: 1200,
      outDir: single ? `dist-${mode}` : 'dist',
      rollupOptions: {
        input: INPUTS[mode] ?? { main: 'index.html', v2: 'v2/index.html' },
        output: single ? { inlineDynamicImports: true } : {},
      },
    },
  };
});
