import { defineConfig } from 'vite';
import { renderSteps, renderRail } from './src/render-content.js';
import { META } from './src/content.js';

// Injecte les panneaux de texte dans index.html au build et en dev :
// la page reste lisible sans JavaScript et sans WebGL.
function prerenderContent() {
  return {
    name: 'poterne-prerender',
    transformIndexHtml(html) {
      return html
        .replace('<!--STEPS-->', renderSteps())
        .replace('<!--RAIL-->', renderRail())
        .replaceAll('%TITLE%', META.title)
        .replaceAll('%DESCRIPTION%', META.description);
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [prerenderContent()],
  build: {
    target: 'es2020',
    modulePreload: false,
    // Mode « artifact » : tout en un seul fichier (polices incluses).
    assetsInlineLimit: mode === 'artifact' ? 100_000_000 : 4096,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 1200,
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
}));
