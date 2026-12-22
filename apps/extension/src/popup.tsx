import { Logo } from '@carrylet/ui';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { type Restored, type State, send } from './messages.ts';
import { mount } from './page.ts';
import { loadSettings, saveSettings } from './settings.ts';

interface Tab {
  id: number;
  host: string;
  protected: boolean;
}

async function currentTab(): Promise<Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return undefined;
  const title = await chrome.action.getTitle({ tabId: tab.id });
  return {
    id: tab.id,
    host: tab.url ? new URL(tab.url).hostname : '',
    protected: title === 'Carrylet: protected',
  };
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
  // Elsewhere there is no site to pause and no reply to read.
  const onSite = tab?.protected || isPaused;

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
      <p>
        <b>
          {tab?.protected && !isPaused
            ? 'Pastes are checked on this page.'
            : 'Not protected on this page.'}
        </b>
      </p>
      <p>Masked this session: {masked}</p>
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
      <p>Dragged text and attached files are not checked.</p>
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
