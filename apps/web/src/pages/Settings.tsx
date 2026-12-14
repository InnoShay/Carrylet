import { SegmentedControl, Toggle } from '@carrylet/ui';
import { useRef, useState } from 'react';
import {
  clearEverything,
  DESTINATIONS,
  loadSettings,
  parseSettings,
  type Settings as Saved,
  saveSettings,
} from '../settings.ts';
import { local, write } from '../storage.ts';
import { cleanCopyStrings, settingsStrings as words } from '../strings.ts';
import { save } from '../tools/card/image.ts';
import { loadTrusted } from '../tools/trust.ts';
import { splitWords } from '../words.ts';

export function Settings() {
  const [settings, setSettings] = useState(loadSettings);
  const [masked, setMasked] = useState(() => settings.maskWords.join(', '));
  const [trusted, setTrusted] = useState(() => loadTrusted().fingerprints.length);
  const [message, setMessage] = useState('');
  const [sure, setSure] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const change = (next: Partial<Saved>) => {
    const all = { ...settings, ...next };
    saveSettings(all);
    setSettings(all);
    setSure(false);
  };
  const reload = () => {
    const fresh = loadSettings();
    setSettings(fresh);
    setMasked(fresh.maskWords.join(', '));
    setTrusted(loadTrusted().fingerprints.length);
  };
  const importFile = async (chosen: File | undefined) => {
    if (!chosen) return;
    const parsed = chosen.size < 200_000 ? parseSettings(await chosen.text()) : undefined;
    if (!parsed) return setMessage(words.badFile);
    saveSettings(parsed);
    reload();
    setMessage(words.imported);
  };

  return (
    <div className="settings">
      <label className="field">
        {words.destination}
        <select
          value={settings.destination}
          onChange={(event) =>
            change({
              destination:
                DESTINATIONS.find((each) => each === event.target.value) ?? 'whatsapp',
            })
          }
        >
          {DESTINATIONS.map((id) => (
            <option key={id} value={id}>
              {cleanCopyStrings.destinations[id]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {words.maskWords}
        <textarea
          rows={3}
          value={masked}
          onChange={(event) => {
            setMasked(event.target.value);
            change({ maskWords: splitWords(event.target.value) });
          }}
        />
      </label>
      <p>
        {words.trusted(trusted)}{' '}
        {trusted > 0 && (
          <button
            type="button"
            className="btn btn-glass btn-sm"
            onClick={() => {
              write(local, 'carrylet.trusted', null);
              setTrusted(0);
            }}
          >
            {words.forgetTrusted}
          </button>
        )}
      </p>
      <div className="field">
        {words.theme}
        <SegmentedControl
          label={words.theme}
          options={(['system', 'light', 'dark'] as const).map((id) => ({
            id,
            name: words.themes[id],
          }))}
          value={settings.theme}
          onChange={(theme) => change({ theme })}
        />
      </div>
      <Toggle
        label={words.cursor}
        checked={settings.cursor}
        onChange={(cursor) => change({ cursor })}
      />
      <Toggle
        label={words.counts}
        checked={settings.countsEnabled}
        onChange={(countsEnabled) => change({ countsEnabled })}
      />
      <p>{words.countsNote}</p>
      <div className="settings-actions">
        <button
          type="button"
          className="btn btn-glass"
          onClick={() =>
            save(
              new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' }),
              'carrylet-settings.json',
            )
          }
        >
          {words.export}
        </button>
        <button
          type="button"
          className="btn btn-glass"
          onClick={() => file.current?.click()}
        >
          {words.import}
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label={words.import}
          onChange={(event) => {
            void importFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <button
          type="button"
          className="btn btn-glass"
          onClick={() => {
            if (!sure) return setSure(true);
            clearEverything();
            reload();
            setSure(false);
            setMessage(words.cleared);
          }}
        >
          {sure ? words.confirmClear : words.clear}
        </button>
      </div>
      <p role="status">{message}</p>
    </div>
  );
}
