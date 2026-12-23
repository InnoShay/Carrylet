import { Icon, Logo } from '@carrylet/ui';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { type Page, type Restored, type State, send } from './messages.ts';
import { mount } from './page.ts';
import { loadSettings, saveSettings } from './settings.ts';

interface Tab {
  id: number;
  host: string;
  /** Absent where the extension is not running, so there is nothing to control. */
  page: Page | undefined;
}

async function currentTab(): Promise<Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return undefined;
  const page: Page | undefined = await chrome.tabs
    .sendMessage(tab.id, { kind: 'page' })
    .catch(() => undefined);
  return { id: tab.id, host: tab.url ? new URL(tab.url).hostname : '', page };
}

function Popup() {
  const [tab, setTab] = useState<Tab>();
  const [masked, setMasked] = useState(0);
  const [paused, setPaused] = useState<string[]>([]);
  const [reply, setReply] = useState('');
  const [said, setSaid] = useState('');

  useEffect(() => {
    void currentTab().then(setTab);
    void send<State>({ kind: 'state' }).then((state) => setMasked(state.masked));
    void loadSettings().then((settings) => setPaused(settings.paused));
  }, []);

  const host = tab?.host ?? '';
  const isPaused = paused.includes(host);
  const onSite = tab?.page !== undefined;
  const checking = Boolean(tab?.page?.box) && !isPaused;

  const restore = async (text: string) => {
    if (!text.trim()) return setSaid('Paste a reply first.');
    const out = await send<Restored | undefined>({ kind: 'restore', text });
    if (!out) return setSaid('That could not be put back.');
    if (out.returned === 0) return setSaid('No saved values were found in it.');
    setReply(out.text);
    try {
      await navigator.clipboard.writeText(out.text);
      setSaid(`Copied with ${out.returned} real value${out.returned === 1 ? '' : 's'}.`);
    } catch {
      setSaid('Copying was blocked. Select the text and copy it.');
    }
  };
  const latest = async () => {
    const found = tab
      ? await chrome.tabs
          .sendMessage(tab.id, { kind: 'lastReply' })
          .catch(() => undefined)
      : undefined;
    const text = (found as { text?: string } | undefined)?.text ?? '';
    if (!text) return setSaid('No reply was found. Paste it below instead.');
    await restore(text);
  };

  return (
    <main>
      <p className="brand">
        <Logo />
        Carrylet
      </p>
      <div className={checking ? 'status on' : 'status'}>
        <Icon name={checking ? 'check' : 'safe'} />
        <p>
          <b>
            {checking
              ? 'Pastes are checked on this page.'
              : 'Not protected on this page.'}
          </b>
          <span>Masked this session: {masked}</span>
        </p>
      </div>
      {onSite && (
        <button
          type="button"
          className="btn btn-glass btn-sm"
          onClick={async () => {
            const next = isPaused
              ? paused.filter((each) => each !== host)
              : [...paused, host];
            await saveSettings({ paused: next });
            setPaused(next);
          }}
        >
          {isPaused ? 'Turn back on for this site' : 'Pause on this site'}
        </button>
      )}
      {onSite && (
        <button type="button" className="btn btn-primary btn-sm" onClick={latest}>
          Copy the latest reply with real values
        </button>
      )}
      <label className="field">
        Or paste a reply
        <textarea
          rows={4}
          value={reply}
          onChange={(event) => setReply(event.target.value)}
        />
      </label>
      <button
        type="button"
        className="btn btn-glass btn-sm"
        onClick={() => restore(reply)}
      >
        Put real values back
      </button>
      <p role="status">{said}</p>
      <p className="small">Dragged text and attached files are not checked.</p>
      <button
        type="button"
        className="btn btn-quiet btn-sm"
        onClick={() => chrome.runtime.openOptionsPage()}
      >
        Settings
      </button>
    </main>
  );
}

createRoot(mount()).render(<Popup />);
