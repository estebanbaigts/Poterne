// Lire et réécrire la zone de saisie sans casser l'éditeur du site
// (ProseMirror chez ChatGPT, textarea ailleurs).

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

function isField(el: HTMLElement): el is HTMLTextAreaElement | HTMLInputElement {
  return el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement;
}

/** Texte de la zone de saisie, lignes comprises. */
export function readComposer(el: HTMLElement): string {
  if (isField(el)) return el.value;
  // Un paragraphe par ligne dans les éditeurs riches.
  const blocks = el.querySelectorAll(':scope > p, :scope > div');
  if (blocks.length > 0) return [...blocks].map((b) => (b as HTMLElement).innerText.replace(/\n$/, '')).join('\n');
  return el.innerText;
}

function same(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  return norm(a) === norm(b);
}

function selectAll(el: HTMLElement): void {
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/**
 * Remplace tout le contenu. Pour un éditeur riche, on passe par un collage
 * simulé (que l'éditeur traite comme un vrai collage), puis par insertText
 * si le collage n'a pas été pris en compte.
 */
export async function writeComposer(el: HTMLElement, text: string): Promise<boolean> {
  if (isField(el)) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  selectAll(el);
  const data = new DataTransfer();
  data.setData('text/plain', text);
  const paste = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
  el.dispatchEvent(paste);
  if (!paste.defaultPrevented) document.execCommand('insertText', false, text);
  await nextFrame();
  if (same(readComposer(el), text)) return true;
  selectAll(el);
  document.execCommand('insertText', false, text);
  await nextFrame();
  return same(readComposer(el), text);
}
