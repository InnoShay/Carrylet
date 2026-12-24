import { Logo, Toggle } from '@carrylet/ui';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { mount } from './page.ts';
import { loadSettings, type Settings, saveSettings } from './settings.ts';
import { SITES } from './sites.ts';

const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+){1,6}$/;

function Options() {
  const [settings, setSettings] = useState<Settings>();
  const [words, setWords] = useState('');
  const [site, setSite] = useState('');
  const [said, setSaid] = useState('');

  useEffect(() => {
    void loadSettings().then((found) => {
      setSettings(found);
      setWords(found.words.join(', '));
    });
  }, []);
  if (!settings) return null;

  const change = async (next: Partial<Settings>) => setSettings(await saveSettings(next));
  const add = async () => {
    const host = site
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    if (!HOST.test(host)) return setSaid('Type a site address such as chat.example.com.');
    // The browser asks the person for this one site, at this moment.
    const granted = await chrome.permissions.request({ origins: [`https://${host}/*`] });
    if (!granted) return setSaid('Permission was not given, so nothing changed.');
    await change({ extraSites: [...new Set([...settings.extraSites, host])] });
    setSite('');
    setSaid(`Added ${host}. Reload that page.`);
  };

  return (
    <main>
      <p className="brand">
        <Logo />
        Carrylet
      </p>
      <h1>Settings</h1>
      <Toggle
        label="Also stop personal details, such as emails and phone numbers"
        checked={settings.personal}
        onChange={(personal) => void change({ personal })}
      />
      <Toggle
        label="Mask without asking"
        checked={settings.auto}
        onChange={(auto) => void change({ auto })}
      />
      <label className="field">
        Words to always hide, separated by commas
        <textarea
          rows={3}
          value={words}
          onChange={(event) => {
            setWords(event.target.value);
            void change({
              words: event.target.value
                .split(',')
                .map((word) => word.trim())
                .filter(Boolean),
            });
          }}
        />
      </label>
      <h2>Protected sites</h2>
      <ul className="sites">
        {Object.values(SITES).map((each) => (
          <li key={each.name}>{each.name}</li>
        ))}
        {settings.extraSites.map((host) => (
          <li key={host}>
            {host}{' '}
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              aria-label={`Remove ${host}`}
              onClick={async () => {
                await change({
                  extraSites: settings.extraSites.filter((each) => each !== host),
                });
                await chrome.permissions.remove({ origins: [`https://${host}/*`] });
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <label className="field">
        Add a site
        <input
          type="text"
          value={site}
          onChange={(event) => setSite(event.target.value)}
        />
      </label>
      <button type="button" className="btn btn-glass btn-sm" onClick={add}>
        Add site
      </button>
      <p role="status">{said}</p>
      <p>
        Everything is checked on this device. Real values are kept in memory for up to an
        hour and are erased when the browser closes. Dragged text and attached files are
        not checked.
      </p>
    </main>
  );
}

createRoot(mount()).render(<Options />);
