// Throwaway. Finds two easy shapes only; the real rules belong to the engine.
const SHAPES = [/AKIA[0-9A-Z]{16}/g, /(?<=password=)[^\s&]+/g];

const mask = (text) =>
  SHAPES.reduce((out, shape) => out.replace(shape, '[[HIDDEN]]'), text);

// Editors turn line breaks into paragraphs, so compare without white space.
const squash = (text) => text.replace(/\s/g, '');

function show(message) {
  const note = document.createElement('div');
  note.textContent = message;
  note.setAttribute('role', 'status');
  note.style.cssText =
    'position:fixed;top:12px;right:12px;z-index:2147483647;padding:12px;' +
    'background:Canvas;color:CanvasText;border:2px solid;font:14px system-ui';
  document.body.append(note);
  setTimeout(() => note.remove(), 8000);
}

const read = (box) => ('value' in box ? box.value : box.innerText);

function insert(box, text) {
  box.focus();
  // The only insert that goes through an editor's own typing path.
  return document.execCommand('insertText', false, text);
}

window.addEventListener(
  'paste',
  (event) => {
    if (!event.isTrusted) return;
    const original = event.clipboardData?.getData('text/plain') ?? '';
    const masked = mask(original);
    if (masked === original) return;

    // Stop first: whatever fails below, the original must not get through.
    event.preventDefault();
    event.stopImmediatePropagation();

    const box = event.target.closest?.('textarea, [contenteditable="true"]');
    const inserted = box ? insert(box, masked) : false;

    setTimeout(async () => {
      if (inserted && squash(read(box)).includes(squash(masked))) {
        show('Prototype: masked text inserted and confirmed.');
        return;
      }
      try {
        await navigator.clipboard.writeText(masked);
        show('Prototype: insert failed. The masked text is on the clipboard.');
      } catch {
        show('Prototype: insert failed and copying failed. Nothing was pasted.');
      }
    }, 100);
  },
  true,
);
