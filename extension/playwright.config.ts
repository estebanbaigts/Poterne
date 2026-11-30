// Tests de bout en bout : l'extension construite (dist/) est chargée dans
// Chromium ; chatgpt.com est servi par une page d'essai locale qui en
// reproduit la structure. Aucune requête ne sort vers le vrai site.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'off' },
});
