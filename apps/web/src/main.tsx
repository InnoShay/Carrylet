import '@carrylet/ui/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { startCounting } from './counting.ts';
import { inMacApp } from './native.ts';
import { registerOffline } from './offline.ts';
import { followSystemTheme } from './theme.ts';

followSystemTheme();
// The Mac app holds its own copy of these screens and sends nothing anywhere.
if (!inMacApp()) {
  startCounting();
  void registerOffline();
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
