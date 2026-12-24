import type { Hit } from './check.ts';

export type Choice = 'masked' | 'asIs' | 'cancel';

const STYLE = `
  :host { all: initial; }
  div.panel { position: fixed; top: 16px; right: 16px; z-index: 2147483647; width: 320px;
    padding: 16px; border-radius: 16px; font: 14px/1.45 system-ui, sans-serif;
    background: #fff; color: #0c0e1a; border: 1px solid #c9ccdb;
    box-shadow: 0 12px 40px rgb(0 0 0 / .25); }
  @media (prefers-color-scheme: dark) {
    div.panel { background: #151829; color: #eef0fb; border-color: #343a5c; } }
  div.panel { animation: in .28s cubic-bezier(.2,.9,.3,1.2); }
  @keyframes in { from { opacity: 0; transform: translateY(-12px); } }
  @media (prefers-reduced-motion: reduce) { div.panel { animation: none; } }
  p.from { margin: 0 0 6px; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
  p.from::before { content: ''; width: 8px; height: 8px; border-radius: 3px; background: #d2a354; }
  h2 { margin: 0 0 8px; font-size: 15px; }
  ul { margin: 0 0 12px; padding-left: 18px; }
  button { font: inherit; padding: 8px 12px; border-radius: 10px; cursor: pointer;
    border: 1px solid currentColor; background: transparent; color: inherit; margin: 0 6px 0 0; }
  button.main { background: #2f45e0; border-color: #2f45e0; color: #fff; }
  button:focus-visible { outline: 3px solid #8a96ff; outline-offset: 2px; }
`;

/** A closed box the page cannot read or press. */
function box(): { root: ShadowRoot; panel: HTMLDivElement; close: () => void } {
  const host = document.createElement('carrylet-panel');
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = STYLE;
  const panel = document.createElement('div');
  panel.className = 'panel';
  root.append(style, panel);
  document.documentElement.append(host);
  return { root, panel, close: () => host.remove() };
}

/** Words that are not written the ordinary way. */
const SPELLED: Record<string, string> = {
  AI: 'AI',
  API: 'API',
  AWS: 'AWS',
  GITHUB: 'GitHub',
  IP: 'IP',
  JWT: 'JWT',
  NPM: 'npm',
  PAN: 'PAN',
  UPI: 'UPI',
  URL: 'URL',
};

/** "AWS_KEY" reads as "AWS key". */
const named = (type: string) =>
  type
    .split('_')
    .map((word, i) => {
      const plain = word.toLowerCase();
      return (
        SPELLED[word] ??
        (i === 0 ? plain.charAt(0).toUpperCase() + plain.slice(1) : plain)
      );
    })
    .join(' ');

const element = (tag: string, text: string) => {
  const made = document.createElement(tag);
  made.textContent = text;
  return made;
};

export function note(text: string): void {
  const { panel, close } = box();
  panel.setAttribute('role', 'status');
  panel.append(element('h2', 'Carrylet'), element('p', text));
  setTimeout(close, 8000);
}

export function ask(found: Hit[]): Promise<Choice> {
  return new Promise((done) => {
    const { panel, close } = box();
    panel.setAttribute('role', 'alertdialog');
    panel.setAttribute('aria-label', 'Carrylet stopped a paste');
    const list = document.createElement('ul');
    for (const hit of found.slice(0, 5))
      list.append(element('li', `${named(hit.type)}: ${hit.hint}`));
    if (found.length > 5) list.append(element('li', `and ${found.length - 5} more`));
    const finish = (choice: Choice) => {
      removeEventListener('keydown', onEscape, true);
      close();
      done(choice);
    };
    const button = (label: string, choice: Choice, main = false) => {
      const made = element('button', label) as HTMLButtonElement;
      made.type = 'button';
      if (main) made.className = 'main';
      made.addEventListener('click', (event) => {
        // A page must not be able to answer for the person.
        if (event.isTrusted) finish(choice);
      });
      return made;
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.isTrusted && event.key === 'Escape') {
        event.stopPropagation();
        finish('cancel');
      }
    };
    addEventListener('keydown', onEscape, true);
    const first = button('Paste masked', 'masked', true);
    const from = element('p', 'Carrylet');
    from.className = 'from';
    panel.append(
      from,
      element('h2', 'This paste holds something private'),
      list,
      first,
      button('Paste as is', 'asIs'),
      button('Cancel', 'cancel'),
    );
    first.focus();
  });
}
