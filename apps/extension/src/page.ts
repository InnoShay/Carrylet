import '@carrylet/ui/styles.css';
import './extension.css';

export function mount(): HTMLElement {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light';
  };
  apply();
  dark.addEventListener('change', apply);
  const root = document.getElementById('root');
  if (!root) throw new Error('No place for the page');
  return root;
}
