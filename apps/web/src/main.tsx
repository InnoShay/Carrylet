import '@carrylet/ui/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { startCounting } from './counting.ts';
import { registerOffline } from './offline.ts';
import { followSystemTheme } from './theme.ts';

followSystemTheme();
startCounting();
void registerOffline();

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
