import { useState } from 'react';
import { type Release, release } from '../release.ts';
import { PanelDemo, PasteDemo } from './Demos.tsx';

const REPOSITORY = 'https://github.com/InnoShay/Carrylet';
const LATEST = `${REPOSITORY}/releases/latest/download`;

/** A Mac file is no use on a phone, so the address is offered to take to the Mac. */
function CopyLink() {
  const [said, setSaid] = useState('');
  return (
    <p className="phone-only">
      <button
        type="button"
        className="btn btn-glass"
        onClick={async () => {
          // Written directly: taking the address is not a use of any tool, so it is not counted.
          try {
            await navigator.clipboard.writeText(window.location.href);
            setSaid('Copied. Open it on your Mac.');
          } catch {
            setSaid(
              `Type this on your Mac: ${window.location.host}${window.location.pathname}`,
            );
          }
        }}
      >
        Copy the link to open on your Mac
      </button>
      <span role="status"> {said}</span>
    </p>
  );
}

export function Download({ latest = release }: { latest?: Release | null }) {
  return (
    <>
      <PanelDemo />
      <section className="sheet glass">
        {latest ? (
          <>
            <p>
              <a className="btn btn-primary" href={`${LATEST}/Carrylet.dmg`}>
                Download for Mac
              </a>
            </p>
            <CopyLink />
            <p>
              Version {latest.version}, {(latest.bytes / 1_000_000).toFixed(0)} MB, for
              macOS 14 or newer.
            </p>
            <p>
              SHA-256: <code className="hash">{latest.sha256}</code>
            </p>
            <h2>The first time you open it</h2>
            <p>
              Carrylet is free and open source but not yet checked by Apple, so macOS will
              ask you to confirm.
            </p>
            <ol>
              <li>
                Open Carrylet. macOS says it cannot verify it. Press Done, not Move to
                Trash.
              </li>
              <li>
                Open System Settings, Privacy and Security, scroll to Security and press
                Open Anyway. The button shows for about an hour after step 1.
              </li>
              <li>Enter your password and press Open.</li>
            </ol>
          </>
        ) : (
          <>
            <p>The Mac app is not released yet. It will need macOS 14 or newer.</p>
            <p>
              You can build it yourself from the <a href={REPOSITORY}>source code</a>.
            </p>
          </>
        )}
        <h2>What the Mac app adds</h2>
        <ul>
          <li>A panel at the top of the screen that opens when you rest the pointer.</li>
          <li>New screenshots copied at once and collected into sets.</li>
          <li>
            Drag a file to the top of the screen to convert, shrink, join or lock it.
          </li>
        </ul>
        <p>You can also install this website from your browser's own menu.</p>
      </section>
    </>
  );
}

export function Extension() {
  return (
    <>
      <PasteDemo />
      <section className="sheet glass">
        <p>
          The extension checks what you paste into ChatGPT, Claude and Gemini for keys and
          personal details before it lands. It is not in a browser store yet.
        </p>
        {release && (
          <p>
            <a href={`${LATEST}/carrylet-chrome.zip`}>Zip for Chrome and Edge</a>
            {' · '}
            <a href={`${LATEST}/carrylet-firefox.zip`}>Zip for Firefox</a>
          </p>
        )}
        <h2>Chrome or Edge</h2>
        <ol>
          <li>
            {release
              ? 'Download the zip and unpack it.'
              : 'Build it from the source code.'}
          </li>
          <li>Open chrome://extensions and turn on Developer mode.</li>
          <li>Press Load unpacked and choose the folder.</li>
        </ol>
        <h2>Firefox</h2>
        <ol>
          <li>{release ? 'Download the zip.' : 'Build it from the source code.'}</li>
          <li>Open about:debugging, then This Firefox.</li>
          <li>
            Press Load Temporary Add-on and choose it. Firefox removes it when it closes.
          </li>
        </ol>
        {!release && (
          <p>
            To build it, run <code>pnpm install</code> and then{' '}
            <code>pnpm --filter @carrylet/extension build</code> in the{' '}
            <a href={REPOSITORY}>source code</a>.
          </p>
        )}
      </section>
    </>
  );
}
