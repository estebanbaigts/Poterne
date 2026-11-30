// Logique commune à tous les sites :
// 1. à l'envoi (Entrée ou bouton), si le message contient des données
//    repérées, on bloque l'envoi, on les remplace dans la zone de saisie
//    par des étiquettes et on affiche le bandeau ;
// 2. l'utilisateur relit puis renvoie (ou l'envoi repart seul, si réglé) :
//    le texte ne contient plus rien à masquer, il part tel quel ;
// 3. dans les réponses, les étiquettes sont remises en clair à l'affichage.

import { MappingTable, detect, unmask } from '@poterne/moteur';
import { requestMask } from '../shared/messages.ts';
import { DEFAULT_SETTINGS, loadSettings, onSettingsChange, type Settings } from '../shared/settings.ts';
import { loadTable, onTableChange } from '../shared/table-store.ts';
import { Banner } from './banner.ts';
import { readComposer, writeComposer } from './composer.ts';
import { Restorer } from './restore.ts';
import type { SiteAdapter } from './sites/types.ts';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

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
  const restorer = new Restorer(site, () => table);
  onTableChange((t) => {
    table = t;
    restorer.refresh();
  });

  const active = () => settings.enabled && !settings.pausedSites.includes(site.id);
  let busy = false;

  // Doit rester synchrone jusqu'à preventDefault : on décide avant d'attendre.
  function intercept(e: Event): void {
    if (!active()) return;
    const composer = site.composer();
    if (!composer) return;
    if (busy) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const text = readComposer(composer);
    const spans = detect(text, { kinds: settings.kinds, customNames: settings.customNames });
    if (spans.length === 0) {
      // Rien à masquer : le message part tel quel.
      banner.markSent();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    busy = true;
    void (async () => {
      try {
        const res = await requestMask(text);
        if (!res?.ok) throw new Error(res?.error ?? 'Pas de réponse du service de l’extension.');
        const written = await writeComposer(composer, res.text);
        if (!written) throw new Error('La zone de saisie n’a pas accepté le texte remplacé.');
        banner.show(res.replacements, settings.reviewBeforeSend, site.composer());
        if (!settings.reviewBeforeSend) {
          await nextFrame();
          await nextFrame();
          site.sendButton()?.click();
        }
      } catch (err) {
        banner.error(err instanceof Error ? err.message : String(err), site.composer());
      } finally {
        busy = false;
      }
    })();
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.isComposing) return;
      const composer = site.composer();
      if (!composer || !(e.target instanceof Node) || !composer.contains(e.target)) return;
      intercept(e);
    },
    true,
  );

  window.addEventListener(
    'click',
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target && site.isSendButton(target)) intercept(e);
    },
    true,
  );

  // Le bouton « Copier » du site copie les étiquettes : on recopie à sa suite
  // le texte remis en clair affiché à l'écran.
  if (site.copyButtonSelector) {
    window.addEventListener(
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
          const text = unmask(source.innerText, table).text;
          void navigator.clipboard.writeText(text).catch(() => undefined);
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

  restorer.start();
}
