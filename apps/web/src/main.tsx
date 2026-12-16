import '@carrylet/ui/styles.css';
import './landing/landing.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { startCounting } from './counting.ts';
import { inMacApp } from './native.ts';
import { registerOffline } from './offline.ts';
import { strings } from './strings.ts';
import { followSystemTheme } from './theme.ts';

followSystemTheme();
// The Mac app holds its own copy of these screens and sends nothing anywhere.
if (!inMacApp()) {
  startCounting();
  void registerOffline();
}

/** The home page is its own code, fetched before the built words are replaced. */
async function start(root: HTMLElement) {
  const home = /^\/(index\.html)?$/.test(location.pathname);
  let Screen = App;
  if (home) {
    try {
      Screen = (await import('./landing/Landing.tsx')).Landing;
    } catch {
      // The words and links built into the page still work; say why nothing else does.
      const note = document.createElement('p');
      note.setAttribute('role', 'alert');
      note.textContent = `${strings.toolFailed} ${strings.reload}.`;
      root.prepend(note);
      return;
    }
  }
  createRoot(root).render(
    <StrictMode>
      <Screen />
    </StrictMode>,
  );
}

const root = document.getElementById('root');
if (root) void start(root);
