import { KINDS, KIND_LABELS, type Kind } from '@poterne/moteur';
import { LIMITS, NAME } from '../shared/brand.ts';
import { loadSettings, saveSettings } from '../shared/settings.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let savedTimer = 0;
function flashSaved(): void {
  const el = $('saved');
  el.classList.add('on');
  clearTimeout(savedTimer);
  savedTimer = window.setTimeout(() => el.classList.remove('on'), 1400);
}

async function main(): Promise<void> {
  document.title = `Réglages · ${NAME}`;
  for (const el of document.querySelectorAll('[data-name]')) el.textContent = NAME;
  for (const l of LIMITS) {
    const li = document.createElement('li');
    li.textContent = l;
    $('limits').appendChild(li);
  }

  const settings = await loadSettings();

  $<HTMLInputElement>(settings.reviewBeforeSend ? 'send-review' : 'send-direct').checked = true;
  for (const input of document.querySelectorAll<HTMLInputElement>('input[name="send"]')) {
    input.addEventListener('change', async () => {
      await saveSettings({ reviewBeforeSend: input.value === 'review' });
      flashSaved();
    });
  }

  const kinds = $('kinds');
  for (const k of KINDS) {
    const label = document.createElement('label');
    label.className = 'choice';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = k;
    box.checked = settings.kinds.includes(k);
    const text = document.createElement('span');
    text.textContent = KIND_LABELS[k];
    label.append(box, text);
    kinds.appendChild(label);
    box.addEventListener('change', async () => {
      const chosen = [...kinds.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value as Kind);
      await saveSettings({ kinds: chosen });
      flashSaved();
    });
  }

  const names = $<HTMLTextAreaElement>('names');
  names.value = settings.customNames.join('\n');
  let t = 0;
  names.addEventListener('input', () => {
    clearTimeout(t);
    t = window.setTimeout(async () => {
      await saveSettings({ customNames: names.value.split('\n').map((s) => s.trim()).filter(Boolean) });
      flashSaved();
    }, 400);
  });
}

void main();
