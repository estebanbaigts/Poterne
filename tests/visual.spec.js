// Captures de référence : une par étape et par format d'écran.
// Le mode ?capture fige le temps, coupe le lissage et place le récit sur l'étape.

import { test, expect } from '@playwright/test';

const STEPS = [0, 1, 2, 3, 4, 5, 6, 7];

async function ready(page) {
  await page.waitForFunction(() => window.__poterneReady === true, null, { timeout: 60_000 });
}

test.describe('étapes', () => {
  for (const s of STEPS) {
    test(`étape ${s}`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      await page.goto(`/?capture&step=${s}`);
      await ready(page);
      expect(await page.evaluate(() => window.__poterneMode)).toBe('3d');
      // Seul le panneau de l'étape courante est visible.
      const visible = await page.$$eval('.step', (els) => els.filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => e.dataset.step));
      expect(visible).toEqual([String(s)]);
      await expect(page).toHaveScreenshot(`step-${s}.png`);
      expect(errors).toEqual([]);
    });
  }
});

test('repli sans WebGL : tout le texte est lisible', async ({ page }) => {
  await page.goto('/?nowebgl');
  await ready(page);
  await expect(page.locator('html')).toHaveClass(/no-webgl/);
  await expect(page.locator('#scene')).toBeHidden();
  for (const s of STEPS) await expect(page.locator(`.step[data-step="${s}"]`)).toBeVisible();
  await expect(page.locator('#install-btn')).toBeDisabled();
});

test('mouvement réduit : pas d’inertie, plans fixes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.waitForFunction(() => window.__poterne !== undefined);
  await page.evaluate(() => window.scrollTo(0, window.__poterne.scroll.scrollFor(3)));
  await page.waitForTimeout(400);
  const v = await page.evaluate(() => ({ value: window.__poterne.scroll.value, target: window.__poterne.scroll.target }));
  expect(Math.abs(v.value - v.target)).toBeLessThan(0.001);
  await expect(page.locator('.step[data-step="3"]')).toHaveCSS('opacity', '1');
});

test('le rail mène à l’étape choisie', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.waitForFunction(() => window.__poterne !== undefined);
  const item = page.locator('.rail__item[data-goto="5"]');
  if (await item.isVisible()) {
    await item.click();
    await page.waitForTimeout(400);
    await expect(page.locator('.rail__item[data-goto="5"]')).toHaveAttribute('aria-current', 'step');
  }
});
