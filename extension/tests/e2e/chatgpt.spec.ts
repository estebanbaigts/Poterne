import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect, test as base, type BrowserContext, type Page, type Worker } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, '../../dist');
const fixture = readFileSync(join(here, 'fixtures/chatgpt.html'), 'utf8');

const FICHE =
  'Rédige un mail pour Marie Lefèvre (marie.lefevre@example.com, 06 12 34 56 78) : remboursement sur FR76 3000 6000 0112 3456 7890 189.';

type Fixtures = { context: BrowserContext; worker: Worker; extensionId: string; page: Page };

const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    // chatgpt.com est servi localement : rien ne part vers le vrai site.
    await context.route('https://chatgpt.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixture }));
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await use(worker);
  },
  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  },
  page: async ({ context, worker }, use) => {
    void worker;
    const page = await context.newPage();
    await page.goto('https://chatgpt.com/');
    await page.waitForSelector('#poterne-style', { state: 'attached' });
    await use(page);
  },
});

async function typeInComposer(page: Page, text: string) {
  await page.locator('#prompt-textarea').click();
  await page.keyboard.insertText(text);
}

test('remplace avant l’envoi, puis remet la réponse en clair', async ({ page, worker }) => {
  const composer = page.locator('#prompt-textarea');
  const user = page.locator('[data-message-author-role="user"]');
  const assistant = page.locator('[data-message-author-role="assistant"]');

  await typeInComposer(page, FICHE);
  await page.keyboard.press('Enter');

  // Premier Entrée : rien n'est envoyé, la saisie est remplacée.
  await expect(composer).toHaveText(/\[NOM_1\] \(\[EMAIL_1\], \[TEL_1\]\) : remboursement sur \[IBAN_1\]\./);
  await expect(user).toHaveCount(0);
  await expect(page.locator('[data-poterne-ui]')).toHaveCount(1);

  // Second Entrée : le message part, avec les étiquettes seulement.
  await page.keyboard.press('Enter');
  await expect(user).toHaveCount(1);
  const sent = await page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain('[NOM_1]');
  for (const secret of ['Lefèvre', 'marie.lefevre@example.com', '06 12 34 56 78', 'FR76']) expect(sent[0]).not.toContain(secret);

  // La réponse s'affiche en clair, valeurs surlignées.
  await expect(assistant).toContainText('Bonjour Marie Lefèvre,');
  await expect(assistant).toContainText('FR76 3000 6000 0112 3456 7890 189');
  await expect(assistant).toContainText('marie.lefevre@example.com');
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('poterne-clair')?.size ?? 0)).toBe(3);
  // Le message envoyé garde ses étiquettes (c'est ce qui est parti), surlignées.
  await expect(user).toContainText('[NOM_1]');
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('poterne-etiquette')?.size ?? 0)).toBe(4);

  // La table est dans la mémoire de session de l'extension.
  const stored = await worker.evaluate(() => chrome.storage.session.get('poterne.table'));
  const entries = (stored['poterne.table'] as { entries: { label: string; value: string }[] }).entries;
  expect(entries.map((e) => e.label)).toEqual(['[NOM_1]', '[EMAIL_1]', '[TEL_1]', '[IBAN_1]']);
});

test('« Copier » donne la réponse en clair', async ({ page }) => {
  await typeInComposer(page, 'Écris à Paul Martin, paul.martin@example.com.');
  await page.keyboard.press('Enter');
  await expect(page.locator('#prompt-textarea')).toHaveText('Écris à [NOM_1], [EMAIL_1].');
  await expect(page.locator('[data-poterne-ui]')).toHaveCount(1);
  await page.keyboard.press('Enter');
  const assistant = page.locator('[data-message-author-role="assistant"]');
  await expect(assistant).toContainText('Bonjour Paul Martin');
  await expect(assistant).toContainText('paul.martin@example.com.');
  await page.locator('[data-testid="copy-turn-action-button"]').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Bonjour Paul Martin');
});

test('un second Entrée pendant le remplacement ne fait rien partir', async ({ page }) => {
  await typeInComposer(page, 'Écris à Paul Martin.');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('#prompt-textarea')).toHaveText('Écris à [NOM_1].');
  const sent = await page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  for (const text of sent) expect(text).not.toContain('Paul Martin');
});

test('un message sans donnée part du premier coup', async ({ page }) => {
  await typeInComposer(page, 'Résume ce compte rendu de réunion en trois points.');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-message-author-role="user"]')).toHaveCount(1);
  await expect(page.locator('[data-poterne-ui]')).toHaveCount(0);
});

test('le bouton d’envoi est intercepté aussi', async ({ page }) => {
  await typeInComposer(page, 'Appeler Marie Lefèvre au 06 12 34 56 78.');
  await page.locator('[data-testid="send-button"]').click();
  await expect(page.locator('#prompt-textarea')).toHaveText('Appeler [NOM_1] au [TEL_1].');
  await expect(page.locator('[data-message-author-role="user"]')).toHaveCount(0);
});

test('noms personnels et pause sur le site, depuis les réglages et la fenêtre', async ({ context, extensionId, page }) => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.locator('#names').fill('Projet Hermès');
  await expect(options.locator('#saved')).toHaveClass(/on/);

  await typeInComposer(page, 'Point sur le Projet Hermès demain.');
  await page.keyboard.press('Enter');
  await expect(page.locator('#prompt-textarea')).toHaveText('Point sur le [NOM_1] demain.');

  // Pause : la fenêtre de l'extension écrit le réglage, le site laisse passer.
  await options.evaluate(() =>
    chrome.storage.local.get('poterne.settings').then((r) =>
      chrome.storage.local.set({ 'poterne.settings': { ...(r['poterne.settings'] as object), pausedSites: ['chatgpt'] } }),
    ),
  );
  await page.locator('#prompt-textarea').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText('Rappeler Marie Lefèvre.');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-message-author-role="user"]')).toContainText('Marie Lefèvre');
});

test('la fenêtre montre la table et la vide', async ({ context, extensionId, page }) => {
  await typeInComposer(page, 'Écris à Marie Lefèvre.');
  await page.keyboard.press('Enter');
  await expect(page.locator('#prompt-textarea')).toHaveText('Écris à [NOM_1].');

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popup.locator('#count')).toHaveText('1');
  await expect(popup.locator('#entries .label')).toHaveText(['[NOM_1]']);
  await expect(popup.locator('#entries .value')).toHaveClass(/hidden/);
  await popup.locator('#reveal').click();
  await expect(popup.locator('#entries .value')).toHaveText('Marie Lefèvre');
  await popup.locator('#clear').click();
  await popup.locator('#clear').click();
  await expect(popup.locator('#count')).toHaveText('0');
});
