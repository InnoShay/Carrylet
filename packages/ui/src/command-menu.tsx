import { useEffect, useRef, useState } from 'react';

export interface Command {
  id: string;
  name: string;
  run: () => void;
}

export function CommandMenu({
  label,
  emptyLabel,
  commands,
  open,
  onClose,
}: {
  label: string;
  emptyLabel: string;
  commands: readonly Command[];
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const found = commands.filter((item) =>
    item.name.toLowerCase().includes(query.toLowerCase()),
  );

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      setQuery('');
      setIndex(0);
      element.showModal();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  const choose = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };

  return (
    <dialog
      ref={dialog}
      className="cmdk"
      aria-label={label}
      onClose={onClose}
      onPointerDown={(event) => {
        if (event.target === dialog.current) onClose();
      }}
    >
      <input
        aria-label={label}
        placeholder={label}
        role="combobox"
        aria-expanded="true"
        aria-controls="commands"
        aria-activedescendant={found[index] ? `command-${found[index].id}` : undefined}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setIndex(0);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            choose(found[index]);
          }
          const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
          if (step && found.length > 0) {
            event.preventDefault();
            setIndex((index + step + found.length) % found.length);
          }
        }}
      />
      <div id="commands" role="listbox" aria-label={label}>
        {found.map((command, i) => (
          // The input above handles the keyboard for every option.
          // biome-ignore lint/a11y/useKeyWithClickEvents: see above
          <div
            key={command.id}
            id={`command-${command.id}`}
            role="option"
            aria-selected={i === index}
            tabIndex={-1}
            onPointerMove={() => setIndex(i)}
            onClick={() => choose(command)}
          >
            {command.name}
          </div>
        ))}
      </div>
      {found.length === 0 && <output>{emptyLabel}</output>}
    </dialog>
  );
}
