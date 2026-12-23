import { strings } from '../strings.ts';
import type { HowTo } from './text.ts';

export function HowToSteps({ howTo }: { howTo: HowTo }) {
  return (
    <section className="howto" aria-label={strings.howTo}>
      <h2>{howTo.heading}</h2>
      <ol>
        {howTo.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p>{howTo.note}</p>
    </section>
  );
}

export function Privacy() {
  return (
    <>
      <h2>Your content</h2>
      <p>
        What you paste or drop is worked on in this browser. It is not uploaded, logged or
        put in the page address. There are no accounts, cookies, adverts or other
        companies' scripts.
      </p>
      <h2>What is saved in this browser</h2>
      <ul>
        <li>Your settings, including the words you asked to always mask.</li>
        <li>Values you chose to trust, only as salted fingerprints.</li>
        <li>
          Real values hidden by Safe Paste, for the current tab only, and erased after an
          hour unused.
        </li>
        <li>Screenshot sets, only if you choose to keep them on this device.</li>
        <li>A copy of the site itself, so that it opens without a connection.</li>
      </ul>
      <p>
        "Clear everything" in <a href="/settings">Settings</a> removes your settings and
        saved values.
      </p>
      <h2>File Tools</h2>
      <p>
        Files you choose are converted, shrunk, joined or locked in this browser and are
        not uploaded. A password you type is used once, is not saved and cannot be
        recovered.
      </p>
      <h2>The Mac app</h2>
      <p>
        It reads the clipboard only when you ask, keeps your settings and shelf list on
        your Mac, and uses the network only for updates, add-ons you choose and the same
        anonymous counts, which setup and Settings can turn off.
      </p>
      <h2>The browser extension</h2>
      <p>
        It reads what you paste into ChatGPT, Claude, Gemini and any site you add, to look
        for keys and personal details, and the text you select when you choose one of its
        copy commands. When you ask for the latest reply with real values, it reads that
        reply. All of this happens in your browser and nothing is sent anywhere.
      </p>
      <ul>
        <li>Your settings are saved in the browser.</li>
        <li>
          Real values it hid are kept in memory only, and erased after an hour unused or
          when the browser closes.
        </li>
        <li>The extension counts nothing.</li>
      </ul>
      <h2>What is counted on this site</h2>
      <p>
        Totals of which tool was used and whether something was run, copied, downloaded,
        undone or failed, with the day. Also one count for a new browser and one if it
        returns within a week. No content, names, identifiers or internet addresses are
        stored. Turn it off in <a href="/settings">Settings</a>.
      </p>
      <p>The company that hosts this site keeps ordinary request logs.</p>
    </>
  );
}

export function Changelog() {
  return (
    <>
      <h2>Web app, December 2026</h2>
      <ul>
        <li>
          Seven tools for text: clean, mask, compare, repair, tables, logs and picture
          cards.
        </li>
        <li>
          File Tools: convert, shrink, join and lock files without uploading them. MP3
          files are made with the LAME encoder (LGPL) and HEIC photos opened with heic-to
          (LGPL); both load only when used.{' '}
          <a href="https://github.com/InnoShay/Carrylet/blob/main/THIRD_PARTY_LICENCES.md">
            Licences and sources
          </a>
          .
        </li>
        <li>Works without a connection once visited, and can be installed.</li>
        <li>
          Screenshot Shelf: collect pictures and send them as one image, PDF or zip.
        </li>
        <li>Settings, with export and import.</li>
        <li>A home page that shows what each tool does.</li>
      </ul>
      <h2>Not released yet</h2>
      <ul>
        <li>A browser extension that checks pastes into AI chats, and a Mac app.</li>
      </ul>
    </>
  );
}
