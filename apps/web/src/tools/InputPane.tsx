import { Icon } from '@carrylet/ui';
import { pasteFromClipboard } from '../clipboard.ts';
import { count } from '../counting.ts';
import { MAX_INPUT_BYTES } from '../limits.ts';
import { strings } from '../strings.ts';

export interface Source {
  text: string;
  /** The formatted version of a paste, dropped as soon as the text is edited. */
  html?: string;
}

const FILES = /\.(?:txt|md|log|json|csv)$/i;

export function InputPane({
  title,
  placeholder,
  source,
  samples,
  onChange,
  onClear,
  onNotice,
  canUndo,
  onUndo,
}: {
  title: string;
  placeholder: string;
  source: Source;
  samples: readonly { name: string; text: () => string }[];
  onChange: (source: Source) => void;
  onClear: () => void;
  onNotice: (text: string) => void;
  canUndo?: boolean;
  onUndo?: () => void;
}) {
  const paste = async () => {
    const pasted = await pasteFromClipboard();
    if (!pasted) onNotice(strings.pasteBlocked);
    else if (!pasted.text && !pasted.html) onNotice(strings.nothingToPaste);
    else onChange(pasted);
  };
  const open = async (file: File | undefined) => {
    if (!file) return;
    if (!FILES.test(file.name)) return onNotice(strings.wrongFile);
    if (file.size > MAX_INPUT_BYTES) return onNotice(strings.tooLarge);
    onChange({ text: await file.text() });
  };

  return (
    <section
      className="pane glass"
      aria-label={title}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        if (event.dataTransfer.files.length === 0) return;
        event.preventDefault();
        void open(event.dataTransfer.files[0]);
      }}
    >
      <div className="pane-h">
        <h2>{title}</h2>
        <span>
          <button type="button" className="btn btn-quiet btn-sm" onClick={paste}>
            <Icon name="clip" />
            {strings.paste}
          </button>
          {canUndo && (
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => {
                count('undo');
                onUndo?.();
              }}
            >
              <Icon name="undo" />
              {strings.undo}
            </button>
          )}
          {source.text !== '' && (
            <button type="button" className="btn btn-quiet btn-sm" onClick={onClear}>
              <Icon name="x" />
              {strings.clear}
            </button>
          )}
        </span>
      </div>
      <div className="pane-b">
        <textarea
          className="in"
          aria-label={title}
          placeholder={placeholder}
          spellCheck={false}
          value={source.text}
          onChange={(event) => onChange({ text: event.target.value })}
          onPaste={(event) => {
            const box = event.currentTarget;
            const all = box.selectionStart === 0 && box.selectionEnd === box.value.length;
            const html = event.clipboardData.getData('text/html');
            // Formatting is only kept when the paste replaces the whole box.
            if (!html || !all) return;
            event.preventDefault();
            onChange({ text: event.clipboardData.getData('text/plain'), html });
          }}
        />
        {source.text === '' && samples.length > 0 && (
          <div className="samples">
            {strings.tryExample}
            {samples.map((sample) => (
              <button
                key={sample.name}
                type="button"
                className="chip"
                onClick={() => onChange({ text: sample.text() })}
              >
                {sample.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
