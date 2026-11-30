// Logique commune à tous les sites :
// 1. à l'envoi (Entrée ou bouton), si le message contient des données
//    repérées, on bloque l'envoi, on les remplace dans la zone de saisie
//    par des étiquettes et on affiche le bandeau ;
// 2. l'utilisateur relit puis renvoie (ou l'envoi repart seul, si réglé) :
//    le texte ne contient plus rien à masquer, il part tel quel ;
// 3. une fois le message affiché dans la conversation, on vérifie qu'il ne
//    contient plus de donnée repérée, et on le dit ;
// 4. dans les réponses, les étiquettes sont remises en clair à l'affichage,
//    et on dit combien ; les zones modifiables (mail rédigé) gardent les
//    étiquettes, leurs boutons « Copier » et « Ouvrir » donnent le clair.

import { LABEL_RE, MappingTable, detect, unmask } from '@poterne/moteur';
import { requestMask, type TabRequest, type TabStatus } from '../shared/messages.ts';
import { DEFAULT_SETTINGS, loadSettings, onSettingsChange, type Settings } from '../shared/settings.ts';
import { loadTable, onTableChange } from '../shared/table-store.ts';
import { Banner, plural, type Notice } from './banner.ts';
import { readComposer, writeComposer } from './composer.ts';
import { Restorer, remainingLabels } from './restore.ts';
import type { MailDraft, SiteAdapter } from './sites/types.ts';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** Délai pendant lequel un message qui apparaît est relié au dernier envoi. */
const SEND_WINDOW = 20_000;

interface SendAttempt {
  at: number;
  /** Dernier message de l'utilisateur avant l'envoi : on attend le suivant. */
  before: HTMLElement | undefined;
  userChecked: boolean;
  answerReported: boolean;
}

const MAIL_LIKE = /@|\[\s*e-?mail[\s_-]*\d+\s*\]/i;
const HEADER = /^\s*(à|a|to|destinataires?|cc|copie|objet|subject)\s*:\s*(.*?)\s*$/i;

/**
 * L'assistant écrit parfois l'en-tête dans le corps du mail (« À :
 * [EMAIL_1] », « Copie : … », « Objet : … »). On s'en sert quand le bloc n'a
 * pas de destinataire ou d'objet, et on retire du corps les lignes utilisées.
 * Une ligne inutilisable (« Copie : DUPONT Jean-Pierre », sans adresse) reste.
 */
export function splitHeaders(d: MailDraft): MailDraft & { cc: string } {
  const out = { to: d.to, cc: '', subject: d.subject, body: d.body };
  const lines = d.body.split('\n');
  const kept: string[] = [];
  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (!line.trim()) continue;
    const m = HEADER.exec(line);
    if (!m) break;
    const key = (m[1] ?? '').toLowerCase();
    const value = m[2] ?? '';
    if (/^(à|a|to|destinataires?)$/.test(key) && !out.to && MAIL_LIKE.test(value)) out.to = value;
    else if (/^(cc|copie)$/.test(key) && !out.cc && MAIL_LIKE.test(value)) out.cc = value;
    else if (/^(objet|subject)$/.test(key) && value && !out.subject) out.subject = value;
    else kept.push(line);
  }
  out.body = [...kept, ...(kept.length > 0 ? [''] : []), ...lines.slice(i)].join('\n').trim();
  return out;
}

export async function start(site: SiteAdapter): Promise<void> {
  let settings: Settings = DEFAULT_SETTINGS;
  let table = new MappingTable();
  try {
    [settings, table] = await Promise.all([loadSettings(), loadTable()]);
  } catch (e) {
    console.warn('[Poterne] lecture des réglages impossible', e);
  }
  onSettingsChange((s) => (settings = s));

  const banner = new Banner();

  // Quand l'extension est rechargée ou mise à jour, l'ancien script reste
  // dans les onglets ouverts, coupé de l'extension (chrome.runtime disparaît).
  // Il voit les envois avant le nouveau et ne peut plus rien remplacer.
  // Chaque script se signe sur la page : un script dépassé par un plus
  // récent s'efface ; seul, il retient l'envoi et demande de recharger.
  const instance = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  document.documentElement.setAttribute('data-poterne-instance', instance);
  const orphaned = () => !globalThis.chrome?.runtime?.id;
  const superseded = () => document.documentElement.getAttribute('data-poterne-instance') !== instance;
  const detach: Array<() => void> = [];
  let retired = false;

  function listen<E extends Event>(type: string, handler: (e: E) => void, capture: boolean): void {
    const wrapped = (e: Event) => {
      if (retired) return;
      if (superseded()) {
        retire();
        return;
      }
      handler(e as E);
    };
    window.addEventListener(type, wrapped, capture);
    detach.push(() => window.removeEventListener(type, wrapped, capture));
  }

  function retire(): void {
    if (retired) return;
    retired = true;
    for (const off of detach) off();
    restorer.stop();
    banner.destroy();
  }

  const RELOAD = 'L’extension a été rechargée ou mise à jour depuis l’ouverture de cette page. Rechargez la page (Cmd + R ou F5), puis renvoyez le message.';
  const restorer = new Restorer(site, () => table);
  onTableChange((t) => {
    table = t;
    restorer.refresh();
  });

  const active = () => settings.enabled && !settings.pausedSites.includes(site.id);
  const detectOptions = () => ({ kinds: settings.kinds, customNames: settings.customNames });
  const anchor = () => site.composer();
  let busy = false;
  let lastSend: SendAttempt | null = null;

  // Ce que l'extension a fait au dernier envoi : dans la console de la page
  // et dans sa fenêtre (diagnostic quand « rien ne se passe »).
  let lastEvent: TabStatus['last'] = null;
  function report(outcome: string): void {
    lastEvent = { at: Date.now(), outcome };
    console.info(`[Poterne] ${outcome}`);
  }
  chrome.runtime.onMessage.addListener((msg: TabRequest, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || msg?.type !== 'status') return false;
    sendResponse({ site: site.name, active: active(), composerFound: !!site.composer(), last: lastEvent } satisfies TabStatus);
    return false;
  });
  console.info(`[Poterne] actif sur ${site.name} : zone de saisie ${site.composer() ? 'reconnue' : 'pas encore trouvée'}.`);

  // ---------------------------------------------------------------- envoi

  // Doit rester synchrone jusqu'à preventDefault : on décide avant d'attendre.
  function intercept(e: Event): void {
    if (!active()) return report('envoi vu, extension en pause sur ce site : rien n’est remplacé.');
    const composer = site.composer();
    if (!composer) return report('envoi vu, mais zone de saisie introuvable : rien n’est remplacé.');
    if (busy) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return report('envoi retenu : remplacement en cours.');
    }
    const text = readComposer(composer);
    const spans = detect(text, detectOptions());
    // Rien à masquer : le message part tel quel.
    if (spans.length === 0) return report(`envoi vu, aucune donnée repérée (${text.length} caractères lus) : le message part tel quel.`);
    report(`envoi retenu : ${plural(spans.length, 'donnée repérée', 'données repérées')}, remplacement…`);
    e.preventDefault();
    e.stopImmediatePropagation();
    if (orphaned()) {
      report('extension rechargée depuis l’ouverture de la page : envoi retenu, rien n’est remplacé.');
      banner.notify({ tone: 'error', title: 'page à recharger', text: `${RELOAD}\nLe message n’a pas été envoyé.` }, composer);
      return;
    }
    busy = true;
    void (async () => {
      try {
        const res = await requestMask(text);
        if (!res?.ok) throw new Error(res?.error ?? 'Pas de réponse du service de l’extension.');
        const written = await writeComposer(composer, res.text);
        if (!written) throw new Error('La zone de saisie n’a pas accepté le texte remplacé.');
        banner.show(res.replacements, settings.reviewBeforeSend, site.composer());
        report(`${plural(res.replacements.length, 'donnée remplacée', 'données remplacées')} dans la zone de saisie.`);
        if (!settings.reviewBeforeSend) {
          await nextFrame();
          await nextFrame();
          const button = site.sendButton();
          if (button) button.click();
          else
            banner.notify(
              {
                tone: 'warn',
                title: 'bouton d’envoi introuvable',
                text: 'Les données sont remplacées dans la zone de saisie. Appuyez sur Entrée pour envoyer.',
              },
              anchor(),
            );
        }
      } catch (err) {
        report(`échec du remplacement : ${err instanceof Error ? err.message : String(err)}`);
        banner.error(err instanceof Error ? err.message : String(err), site.composer());
      } finally {
        busy = false;
      }
    })();
  }

  /** Le message part (l'envoi n'a pas été retenu) : on le vérifiera à l'affichage. */
  function noteSend(e: Event): void {
    if (e.defaultPrevented || !active()) return;
    lastSend = { at: performance.now(), before: lastOfRole('user'), userChecked: false, answerReported: false };
    if (banner.tone === 'info') banner.hideSoon(1500);
  }

  listen<KeyboardEvent>(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.isComposing) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (!target) return;
      const composer = site.composer();
      if (composer?.contains(target)) {
        intercept(e);
        noteSend(e);
      } else if ((target.isContentEditable || target instanceof HTMLTextAreaElement) && !site.mailBlock?.(target)) {
        // Zone de saisie non reconnue (le site a changé ?) : on ne retient
        // rien, mais on vérifiera le message s'il part.
        report('Entrée dans une zone de saisie non reconnue : rien n’est remplacé.');
        noteSend(e);
      }
    },
    true,
  );

  listen(
    'click',
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target || !site.isSendButton(target)) return;
      intercept(e);
      noteSend(e);
    },
    true,
  );

  // ------------------------------------------- vérification après l'envoi

  const recent = () => !!lastSend && performance.now() - lastSend.at < SEND_WINDOW;

  function lastOfRole(role: 'user' | 'assistant'): HTMLElement | undefined {
    return [...site.messages()].reverse().find((m) => site.role(m) === role);
  }

  /**
   * Attend que le texte du dernier message d'un rôle ne bouge plus (la page
   * peut le réafficher ou l'écrire en flux), puis appelle done.
   */
  function whenSettled(role: 'user' | 'assistant', quietMs: number, done: (m: HTMLElement) => void): void {
    let previous = '';
    let still = 0;
    const started = performance.now();
    const timer = window.setInterval(() => {
      const m = lastOfRole(role);
      const text = m?.innerText ?? '';
      if (text && text === previous) still += 250;
      else still = 0;
      previous = text;
      if (m && still >= quietMs) {
        clearInterval(timer);
        done(m);
      } else if (performance.now() - started > 180_000) clearInterval(timer);
    }, 250);
  }

  /** Le message affiché dans la conversation ne doit plus contenir de donnée repérée. */
  function checkSent(m: HTMLElement): void {
    const text = m.innerText;
    const labelSpans = [...text.matchAll(LABEL_RE)].map((x) => ({ start: x.index, end: x.index + x[0].length }));
    const leaks = detect(text, detectOptions()).filter((s) => !labelSpans.some((l) => s.start < l.end && s.end > l.start));
    if (leaks.length > 0) {
      banner.notify(
        {
          tone: 'error',
          title: `${plural(leaks.length, 'donnée partie', 'données parties')} en clair`,
          items: leaks.map((s) => ({ kind: s.kind, value: s.value })),
          text:
            'Ce message a été envoyé sans être retenu par l’extension (raccourci ou bouton non reconnu, page pas encore prête). ' +
            'Le service a reçu ces valeurs. Vous pouvez supprimer la conversation sur le site.',
        },
        anchor(),
      );
      console.warn('[Poterne] message envoyé avec des données repérées', leaks.map((s) => s.kind));
      return;
    }
    const labels = new Set([...text.matchAll(LABEL_RE)].map((x) => x[0]).filter((l) => table.valueFor(l) !== undefined));
    if (labels.size === 0) {
      if (banner.tone === 'info') banner.hide();
      return;
    }
    banner.notify(
      {
        tone: 'ok',
        title: 'message vérifié après l’envoi',
        text: `Parti avec ${plural(labels.size, 'étiquette', 'étiquettes')}, sans donnée repérée en clair. La réponse sera remise en clair ici.`,
        ttl: 5000,
      },
      anchor(),
    );
  }

  /** Ce que la remise en clair a fait dans la réponse. */
  function reportAnswer(m: HTMLElement): void {
    restorer.process();
    const restored = restorer.restoredCount(m);
    const { editable, unknown } = remainingLabels(m, table);
    const editableSet = [...new Set(editable)];
    const unknownSet = [...new Set(unknown)];
    if (restored === 0 && editableSet.length === 0 && unknownSet.length === 0) return;

    const lines: string[] = [];
    if (restored > 0)
      lines.push(
        `${plural(restored, 'valeur remise', 'valeurs remises')} en clair, surlignées en ambre, sur cet écran seulement. Le site n’a reçu que les étiquettes.`,
      );
    if (editableSet.length > 0)
      lines.push(
        `Le mail rédigé garde ${plural(editableSet.length, 'étiquette', 'étiquettes')} : le site peut enregistrer ce bloc, l’extension n’y écrit pas. ` +
          'Ses boutons « Copier » et « Ouvrir » donnent la version en clair.',
      );
    if (unknownSet.length > 0)
      lines.push(
        `${plural(unknownSet.length, 'étiquette inconnue', 'étiquettes inconnues')} de la table (vidée, ou écrite par l’assistant) : elles restent telles quelles.`,
      );
    const notice: Notice = {
      tone: unknownSet.length > 0 ? 'warn' : 'ok',
      title:
        editableSet.length > 0
          ? 'mail rédigé avec les étiquettes'
          : restored > 0
            ? `réponse remise en clair : ${plural(restored, 'valeur', 'valeurs')}`
            : 'étiquettes inconnues dans la réponse',
      items: unknownSet.map((label) => ({ label })),
      text: lines.join('\n'),
      ttl: unknownSet.length > 0 ? undefined : 8000,
    };
    const block = site.mailBlock?.(m.querySelector('[contenteditable]') ?? m);
    if (editableSet.length > 0 && block && site.mailDraft) {
      notice.actions = [{ label: 'Copier le mail en clair', primary: true, run: () => void copyClear(site.mailDraft!(block).body) }];
    }
    banner.notify(notice, anchor());
  }

  restorer.onPass = () => {
    if (superseded()) return retire();
    if (!lastSend || !recent()) return;
    const send = lastSend;
    const user = lastOfRole('user');
    if (!send.userChecked && user && user !== send.before) {
      send.userChecked = true;
      whenSettled('user', 750, checkSent);
    }
    if (send.userChecked && !send.answerReported) {
      const answer = lastOfRole('assistant');
      // La réponse de cet envoi est après le message de l'utilisateur.
      if (user && answer && user.compareDocumentPosition(answer) & Node.DOCUMENT_POSITION_FOLLOWING) {
        send.answerReported = true;
        whenSettled('assistant', 2000, reportAnswer);
      }
    }
  };

  // ---------------------------------------------------------- copie en clair

  /** Copie le texte remis en clair. alreadyClear : valeurs déjà remises à l'écran. */
  async function copyClear(text: string, alreadyClear = 0): Promise<void> {
    const { text: clear, restored } = unmask(text, table);
    const count = restored.length + alreadyClear;
    try {
      await navigator.clipboard.writeText(clear);
      banner.notify(
        {
          tone: 'ok',
          title: 'copié en clair',
          text: `${plural(count, 'valeur remise', 'valeurs remises')} dans le texte copié.`,
          ttl: 3000,
        },
        anchor(),
      );
    } catch {
      banner.notify(
        {
          tone: 'error',
          title: 'copie en clair impossible',
          text: 'Le presse-papiers contient la version du site, avec les étiquettes.',
        },
        anchor(),
      );
    }
  }

  // Le bouton « Copier » du site copie les étiquettes : on recopie à sa suite
  // le texte remis en clair.
  if (site.copyButtonSelector) {
    listen(
      'click',
      (e) => {
        const btn = e.target instanceof Element ? e.target.closest(site.copyButtonSelector ?? '') : null;
        if (!btn || table.size === 0) return;
        const source = site.copySource?.(btn) ?? lastAnswer(btn);
        if (!source) return;
        // Le texte est lu et remis en clair au moment d'écrire, après la copie
        // du site : il ne dépend pas de l'avancement de la remise en clair à
        // l'écran.
        window.setTimeout(() => {
          // Valeurs déjà remises à l'écran, plus étiquettes restantes (zones
          // modifiables) : s'il n'y a ni l'un ni l'autre, la copie du site suffit.
          const shown = restorer.restoredCount(source);
          if (shown === 0 && unmask(source.innerText, table).restored.length === 0) return;
          void copyClear(source.innerText, shown);
        }, 150);
      },
      true,
    );
  }

  // Dernière réponse du tour qui contient le bouton (ou de la page).
  function lastAnswer(btn: Element): HTMLElement | undefined {
    const turn = site.turnSelector ? btn.closest(site.turnSelector) : null;
    return [...site.messages()].reverse().find((m) => site.role(m) === 'assistant' && (!turn || turn.contains(m) || m.contains(turn)));
  }

  // ------------------------------------------------- ouverture du mail rédigé

  // Les boutons « Ouvrir dans la messagerie » du site ouvrent le mail avec les
  // étiquettes. On les retient et on propose la version en clair.
  function openUrl(url: string, newTab: boolean): void {
    const a = document.createElement('a');
    a.href = url;
    if (newTab) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    a.click();
  }

  function clearDraft(d: MailDraft): MailDraft & { cc: string; count: number } {
    const parts = splitHeaders(d);
    const to = unmask(parts.to, table);
    const cc = unmask(parts.cc, table);
    const subject = unmask(parts.subject, table);
    const body = unmask(parts.body, table);
    const address = (t: string) => (/@/.test(t) ? t : '');
    return {
      to: address(to.text),
      cc: address(cc.text),
      subject: subject.text,
      body: body.text,
      count: to.restored.length + cc.restored.length + subject.restored.length + body.restored.length,
    };
  }

  function offerClearMail(draft: MailDraft): void {
    const clear = clearDraft(draft);
    const q = (s: string) => encodeURIComponent(s);
    const mailto = (s: string) => q(s).replace(/%40/g, '@');
    banner.notify(
      {
        tone: 'warn',
        title: 'ce mail contient des étiquettes',
        text:
          `Le site l’ouvrirait avec ${plural(clear.count, 'étiquette', 'étiquettes')}. ` +
          `Les boutons ci-dessous l’ouvrent avec les vraies valeurs, directement dans votre messagerie : ${site.name} ne les reçoit pas.`,
        actions: [
          {
            label: 'Ouvrir dans Gmail, en clair',
            primary: true,
            run: () =>
              openUrl(
                `https://mail.google.com/mail/?view=cm&fs=1&to=${q(clear.to)}&cc=${q(clear.cc)}&su=${q(clear.subject)}&body=${q(clear.body)}`,
                true,
              ),
          },
          {
            label: 'Ouvrir dans l’application mail, en clair',
            run: () =>
              openUrl(
                `mailto:${mailto(clear.to)}?${clear.cc ? `cc=${mailto(clear.cc)}&` : ''}subject=${q(clear.subject)}&body=${q(clear.body)}`,
                false,
              ),
          },
          { label: 'Copier en clair', run: () => void copyClear(clear.body) },
        ],
      },
      anchor(),
    );
  }

  function mailGuard(e: Event): void {
    if (!site.isMailOpenButton || !site.mailDraft || !site.mailBlock || table.size === 0) return;
    const button = e.target instanceof Element ? e.target.closest('button, [role="button"], a') : null;
    if (!button || !site.isMailOpenButton(button)) return;
    if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
    const block = site.mailBlock(button);
    if (!block) return;
    const draft = site.mailDraft(block);
    if (clearDraft(draft).count === 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'click' || e.type === 'keydown') offerClearMail(draft);
  }
  for (const type of ['pointerdown', 'mousedown', 'click', 'keydown']) listen(type, mailGuard, true);

  restorer.start();
}
