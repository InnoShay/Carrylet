import { type Hit, hits } from './check.ts';
import { insert, rememberPlace } from './insert.ts';
import { type Masked, type Message, send } from './messages.ts';
import { ask, note } from './panel.ts';
import { readSettings, type Settings } from './settings.ts';
import { siteFor } from './sites.ts';

const site = siteFor(location.hostname);
// Until the saved choices arrive, the strictest ones apply.
let settings: Settings = readSettings({});
void chrome.storage.local.get('settings').then((stored) => {
  settings = readSettings(stored.settings);
  report();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.settings) return;
  settings = readSettings(changes.settings.newValue);
  report();
});

const paused = () => settings.paused.includes(location.hostname);

/** Only says "protected" when there is a box it knows how to type into. */
let said: boolean | undefined;
function report(): void {
  const now = !paused() && document.querySelector(site.composer) !== null;
  if (now === said) return;
  said = now;
  void send({ kind: 'status', protected: now }).catch(() => {});
}
let waiting = false;
new MutationObserver(() => {
  if (waiting) return;
  waiting = true;
  setTimeout(() => {
    waiting = false;
    report();
  }, 500);
}).observe(document, { childList: true, subtree: true });

async function handle(box: HTMLElement, original: string, found: Hit[]): Promise<void> {
  const back = rememberPlace(box);
  const choice = settings.auto ? 'masked' : await ask(found);
  if (choice === 'cancel') return;
  back();
  if (choice === 'asIs') {
    if (!(await insert(box, original)))
      note('Carrylet could not type it in. Nothing was pasted.');
    return;
  }
  let masked: string;
  try {
    masked = (await send<Masked>({ kind: 'mask', text: original })).text;
  } catch {
    note('Carrylet could not mask it. Nothing was pasted.');
    return;
  }
  back();
  if (await insert(box, masked)) {
    if (settings.auto) note('Carrylet masked this paste before it landed.');
    return;
  }
  // The original must never get through just because typing failed.
  try {
    await navigator.clipboard.writeText(masked);
    note('Carrylet could not type it in. The masked text is on your clipboard.');
  } catch {
    note('Carrylet could not type it in or copy it. Nothing was pasted.');
  }
}

window.addEventListener(
  'paste',
  (event) => {
    if (!event.isTrusted || paused()) return;
    const original = event.clipboardData?.getData('text/plain') ?? '';
    if (!original) return;
    const target = event.composedPath()[0];
    const box =
      target instanceof Element
        ? target.closest<HTMLElement>('textarea, input, [contenteditable]')
        : null;
    if (!box) return;
    // Putting a password into a password box is what it is for.
    if (box instanceof HTMLInputElement && box.type === 'password') return;
    let found: Hit[];
    try {
      found = hits(original, settings);
    } catch {
      found = [{ type: 'unchecked text', hint: 'it could not be checked' }];
    }
    if (found.length === 0) return;
    // Stop first: whatever happens next, the original does not get through by itself.
    event.preventDefault();
    event.stopImmediatePropagation();
    void handle(box, original, found);
  },
  true,
);

chrome.runtime.onMessage.addListener((message: Message, _, reply) => {
  if (message.kind === 'page') {
    reply({ box: document.querySelector(site.composer) !== null });
    return;
  }
  if (message.kind !== 'lastReply') return;
  const all = site.reply ? document.querySelectorAll<HTMLElement>(site.reply) : [];
  reply({ text: [...all].at(-1)?.innerText ?? '' });
});
