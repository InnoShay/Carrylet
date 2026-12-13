import { local, read, write } from './storage.ts';

const KEY = 'carrylet.theme';
const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;

/** The system decides until the person picks a side. */
export function applyTheme(): void {
  const saved = read(local, KEY);
  const theme = saved === 'light' || saved === 'dark' ? saved : dark() ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
}

export function switchTheme(): void {
  write(local, KEY, document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  applyTheme();
}

export function followSystemTheme(): void {
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
}
