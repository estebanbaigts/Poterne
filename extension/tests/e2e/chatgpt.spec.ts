import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect, test as base, type BrowserContext, type Page, type Worker } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
// Build des tests (npm run e2e) : bandeau en Shadow DOM ouvert.
const dist = resolve(here, process.env.POTERNE_DIST ?? '../../dist-e2e');
const fixture = readFileSync(join(here, 'fixtures/chatgpt.html'), 'utf8');

const FICHE =
  'Rédige un mail pour Marie Lefèvre (marie.lefevre@example.com, 06 12 34 56 78) : remboursement sur FR76 3000 6000 0112 3456 7890 189.';

// Zone de saisie et bouton d'envoi de la page d'essai (structure du vrai site).
const COMPOSER = 'form .ProseMirror';
const SEND = 'button[aria-label="Envoyer le prompt"]';
// Bandeau de l'extension : ton et titre reflétés sur l'hôte.
const BANNER = '[data-poterne-ui]';
const sentMessages = (page: Page) => page.evaluate(() => (window as unknown as { sent: string[] }).sent);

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
    // Messagerie ouverte par l'extension : rien ne part vers le vrai site.
    await context.route('https://mail.google.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Gmail</p>' }));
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
  await page.locator(COMPOSER).click();
  await page.keyboard.insertText(text);
}

test('remplace avant l’envoi, puis remet la réponse en clair', async ({ page, worker }) => {
  const composer = page.locator(COMPOSER);
  const user = page.locator('[data-conversation-role="user"]');
  const assistant = page.locator('[data-conversation-role="assistant"]');

  await typeInComposer(page, FICHE);
  await page.keyboard.press('Enter');

  // Premier Entrée : rien n'est envoyé, la saisie est remplacée.
  await expect(composer).toHaveText(/\[NOM_1\] \(\[EMAIL_1\], \[TEL_1\]\) : remboursement sur \[IBAN_1\]\./);
  await expect(user).toHaveCount(0);
  // Le bandeau dit ce qui a été remplacé, valeur par valeur.
  const banner = page.locator(BANNER);
  await expect(banner).toHaveAttribute('data-tone', 'info');
  await expect(banner).toHaveAttribute('data-title', /4 données remplacées/);
  await expect(banner.locator('.list li').first()).toContainText('Marie Lefèvre');
  await expect(banner.locator('.list li').first()).toContainText('[NOM_1]');

  // Second Entrée : le message part, avec les étiquettes seulement.
  await page.keyboard.press('Enter');
  await expect(user).toHaveCount(1);
  // Vérification du message affiché : rien de repéré en clair.
  await expect(banner).toHaveAttribute('data-title', 'message vérifié après l’envoi');
  await expect(banner).toHaveAttribute('data-tone', 'ok');
  const sent = await page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain('[NOM_1]');
  for (const secret of ['Lefèvre', 'marie.lefevre@example.com', '06 12 34 56 78', 'FR76']) expect(sent[0]).not.toContain(secret);

  // La réponse s'affiche en clair, valeurs surlignées.
  await expect(assistant).toContainText('Bonjour Marie Lefèvre,');
  await expect(assistant).toContainText('FR76 3000 6000 0112 3456 7890 189');
  await expect(assistant).toContainText('marie.lefevre@example.com');
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('poterne-clair')?.size ?? 0)).toBe(3);
  // Puis le bilan de la remise en clair.
  await expect(banner).toHaveAttribute('data-title', 'réponse remise en clair : 3 valeurs', { timeout: 10_000 });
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
  await expect(page.locator(COMPOSER)).toHaveText('Écris à [NOM_1], [EMAIL_1].');
  await expect(page.locator(BANNER)).toHaveAttribute('data-tone', 'info');
  await page.keyboard.press('Enter');
  const assistant = page.locator('[data-conversation-role="assistant"]');
  await expect(assistant).toContainText('Bonjour Paul Martin');
  await expect(assistant).toContainText('paul.martin@example.com.');
  await page.locator('section > button[aria-label="Copier"]').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Bonjour Paul Martin');
});

test('un second Entrée pendant le remplacement ne fait rien partir', async ({ page }) => {
  await typeInComposer(page, 'Écris à Paul Martin.');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator(COMPOSER)).toHaveText('Écris à [NOM_1].');
  const sent = await page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  for (const text of sent) expect(text).not.toContain('Paul Martin');
});

test('un message sans donnée part du premier coup', async ({ page }) => {
  await typeInComposer(page, 'Résume ce compte rendu de réunion en trois points.');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-conversation-role="user"]')).toHaveCount(1);
  await expect(page.locator('[data-poterne-ui]')).toHaveCount(0);
});

test('le bouton d’envoi est intercepté aussi', async ({ page }) => {
  await typeInComposer(page, 'Appeler Marie Lefèvre au 06 12 34 56 78.');
  await page.locator(SEND).click();
  await expect(page.locator(COMPOSER)).toHaveText('Appeler [NOM_1] au [TEL_1].');
  await expect(page.locator('[data-conversation-role="user"]')).toHaveCount(0);
});

test('noms personnels et pause sur le site, depuis les réglages et la fenêtre', async ({ context, extensionId, page }) => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.locator('#names').fill('Projet Hermès');
  await expect(options.locator('#saved')).toHaveClass(/on/);

  await typeInComposer(page, 'Point sur le Projet Hermès demain.');
  await page.keyboard.press('Enter');
  await expect(page.locator(COMPOSER)).toHaveText('Point sur le [NOM_1] demain.');

  // Pause : la fenêtre de l'extension écrit le réglage, le site laisse passer.
  await options.evaluate(() =>
    chrome.storage.local.get('poterne.settings').then((r) =>
      chrome.storage.local.set({ 'poterne.settings': { ...(r['poterne.settings'] as object), pausedSites: ['chatgpt'] } }),
    ),
  );
  await page.locator(COMPOSER).click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText('Rappeler Marie Lefèvre.');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-conversation-role="user"]')).toContainText('Marie Lefèvre');
});

test('la fenêtre montre la table et la vide', async ({ context, extensionId, page }) => {
  await typeInComposer(page, 'Écris à Marie Lefèvre.');
  await page.keyboard.press('Enter');
  await expect(page.locator(COMPOSER)).toHaveText('Écris à [NOM_1].');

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

test('un mail rédigé dans la réponse ne détourne pas la zone de saisie', async ({ page }) => {
  // Sur le vrai site, le bloc d'écriture (mail rédigé) est lui aussi un
  // éditeur ProseMirror : l'extension le prenait pour la zone de saisie et
  // laissait partir le message suivant en clair. Il ne doit pas non plus
  // recevoir les vraies valeurs.
  await page.evaluate(() => ((window as unknown as { writingBlock: boolean }).writingBlock = true));
  await typeInComposer(page, 'Rédige un mail pour Paul Martin, paul.martin@example.com.');
  await page.keyboard.press('Enter');
  await expect(page.locator(COMPOSER)).toHaveText('Rédige un mail pour [NOM_1], [EMAIL_1].');
  await expect(page.locator(BANNER)).toHaveAttribute('data-tone', 'info');
  await page.keyboard.press('Enter');
  // Le bloc d'écriture est un éditeur que le site peut enregistrer : on n'y
  // écrit jamais les vraies valeurs, il garde les étiquettes.
  const block = page.locator('[data-testid="chatgpt-writing-block"] .ProseMirror');
  await expect(block).toContainText('Écrivez à [EMAIL_1].');
  await page.waitForTimeout(500);
  await expect(block).toContainText('Bonjour [NOM_1],');
  await expect(block).not.toContainText('Paul Martin');
  await expect(page.locator(BANNER)).toHaveAttribute('data-title', 'mail rédigé avec les étiquettes', { timeout: 10_000 });

  // « Copier » du bloc : le mail seul, en clair.
  await page.locator('[data-testid="chatgpt-writing-block"] button[aria-label="Copier"]').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('Bonjour Paul Martin,\nNous vous remboursons sur le compte (inconnu).\nUne question ? Écrivez à paul.martin@example.com.');
  await expect(page.locator(BANNER)).toHaveAttribute('data-title', 'copié en clair');

  // « Ouvrir dans la messagerie » : retenu, l'extension propose le clair.
  const opened = () => page.evaluate(() => (window as unknown as { opened?: string }).opened ?? null);
  await page.locator('button[aria-label="Ouvrir dans la messagerie"]').click();
  await expect(page.locator(BANNER)).toHaveAttribute('data-title', 'ce mail contient des étiquettes');
  expect(await opened()).toBeNull();
  const [gmail] = await Promise.all([
    page.context().waitForEvent('page'),
    page.locator(BANNER).getByRole('button', { name: 'Ouvrir dans Gmail, en clair' }).click(),
  ]);
  const url = decodeURIComponent(gmail.url());
  expect(url).toContain('to=paul.martin@example.com');
  expect(url).toContain('Bonjour Paul Martin');
  expect(url).not.toContain('[NOM_1]');
  await gmail.close();
  expect(await opened()).toBeNull();

  // Plus de choix « ouvrir avec les étiquettes » : il prêtait à confusion.
  await page.locator('button[aria-label="Ouvrir dans la messagerie"]').click();
  await expect(page.locator(BANNER).getByRole('button')).toHaveText(['×', 'Ouvrir dans Gmail, en clair', 'Ouvrir dans l’application mail, en clair', 'Copier en clair']);
  expect(await opened()).toBeNull();

  // Message suivant, tapé dans la vraie zone de saisie : il est bien retenu.
  await typeInComposer(page, 'Ajoute le numéro de Marie Lefèvre : 06 12 34 56 78.');
  await page.keyboard.press('Enter');
  await expect(page.locator(COMPOSER)).toHaveText('Ajoute le numéro de [NOM_2] : [TEL_1].');
  const sent = await page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  expect(sent).toHaveLength(1);

  // Envoi par le bouton. Un clic pendant le remplacement est retenu : on
  // réessaie jusqu'à ce que le message parte (zone vide ensuite, sans effet).
  await expect(async () => {
    await page.locator(SEND).click();
    expect(await page.evaluate(() => (window as unknown as { sent: string[] }).sent.length)).toBe(2);
  }).toPass();
  const last = await page.evaluate(() => (window as unknown as { sent: string[] }).sent[1]);
  expect(last).not.toContain('Lefèvre');
});

test('un envoi que l’extension n’a pas retenu est signalé', async ({ page }) => {
  // Simule un changement du site : la zone de saisie n'est plus reconnue.
  await page.locator(COMPOSER).evaluate((el) => el.setAttribute('contenteditable', 'plaintext-only'));
  await typeInComposer(page, 'Rappeler Marie Lefèvre au 06 12 34 56 78.');
  await page.keyboard.press('Enter');
  expect(await sentMessages(page)).toEqual(['Rappeler Marie Lefèvre au 06 12 34 56 78.']);
  const banner = page.locator(BANNER);
  await expect(banner).toHaveAttribute('data-tone', 'error');
  await expect(banner).toHaveAttribute('data-title', '2 données parties en clair');
  await expect(banner.locator('.list')).toContainText('Marie Lefèvre');
  await expect(banner.locator('.list')).toContainText('06 12 34 56 78');
});

test('chaque envoi est décrit dans la console de la page', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => {
    if (m.text().startsWith('[Poterne]')) logs.push(m.text());
  });
  await typeInComposer(page, 'Résume ce compte rendu.');
  await page.keyboard.press('Enter');
  await typeInComposer(page, 'Écris à Marie Lefèvre.');
  await page.keyboard.press('Enter');
  await expect.poll(() => logs.join('\n')).toContain('envoi vu, aucune donnée repérée');
  await expect.poll(() => logs.join('\n')).toContain('envoi retenu : 1 donnée repérée');
  await expect.poll(() => logs.join('\n')).toContain('1 donnée remplacée dans la zone de saisie');
});

test('un ancien script laisse la main au script plus récent', async ({ page }) => {
  // Après une mise à jour de l'extension, l'ancien script reste dans la page.
  // Simule un script plus récent : celui de la page doit s'effacer.
  await page.evaluate(() => document.documentElement.setAttribute('data-poterne-instance', 'plus-recent'));
  await typeInComposer(page, 'Écris à Marie Lefèvre.');
  await page.keyboard.press('Enter');
  // Il ne retient plus rien (c'est au script récent de le faire).
  expect(await sentMessages(page)).toEqual(['Écris à Marie Lefèvre.']);
});
