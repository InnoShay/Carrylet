export type ToolName =
  | 'clean-copy'
  | 'safe-paste'
  | 'what-changed'
  | 'fix-json'
  | 'table-mover'
  | 'log-trim'
  | 'chat-card'
  | 'screenshot-shelf'
  | 'file-tools';

import { HOW_TOS } from './pages/text.ts';

export interface Route {
  path: string;
  title: string;
  description: string;
  /** The line under the page's name, shown before any code has run. */
  heading: string;
}

const route = (
  path: string,
  heading: string,
  description: string,
  title?: string,
): Route => ({
  path,
  heading,
  description,
  title: title ?? `${heading} · Carrylet`,
});

/** Only pages that work are listed. The build writes a real page for each. */
export const TOOL_ROUTES: Record<ToolName | 'app', Route> = {
  app: route(
    '/app',
    'Carrylet tools',
    'Small tools for the things you move between apps.',
    'Carrylet tools',
  ),
  'clean-copy': route(
    '/clean-copy',
    'Clean Copy',
    'Clean a copied answer for where it is going.',
  ),
  'safe-paste': route(
    '/safe-paste',
    'Safe Paste',
    'Hide keys and passwords before you paste.',
  ),
  'what-changed': route(
    '/what-changed',
    'What Changed',
    'See what differs between two versions.',
  ),
  'fix-json': route('/fix-json', 'Fix JSON', 'Repair broken JSON and see each change.'),
  'table-mover': route(
    '/table-mover',
    'Table Mover',
    'Move a table without losing its shape.',
  ),
  'log-trim': route(
    '/log-trim',
    'Log Trim',
    'Shorten a long log to the lines that matter.',
  ),
  'chat-card': route('/chat-card', 'Chat Card', 'Share an answer as a tidy picture.'),
  'screenshot-shelf': route(
    '/screenshot-shelf',
    'Screenshot Shelf',
    'Collect screenshots and send them as one.',
  ),
  'file-tools': route(
    '/file-tools',
    'File Tools',
    'Convert, shrink, join and lock files without uploading them.',
  ),
};

export const INFO_ROUTES = {
  download: route('/download', 'Get the Mac app', 'Carrylet at the top of your screen.'),
  extension: route('/extension', 'Browser extension', 'Check pastes into AI chats.'),
  settings: route(
    '/settings',
    'Settings',
    'Choose how Carrylet behaves in this browser.',
  ),
  privacy: route('/privacy', 'Privacy', 'What stays on your device and what is counted.'),
  changelog: route('/changelog', 'What is new', 'Changes to Carrylet.'),
};
export type InfoName = keyof typeof INFO_ROUTES;

export { HOW_TOS };

export const HOME: Route = route(
  '/',
  'Carrylet',
  'Small tools for the things you move between apps. Your content stays on your device.',
  'Carrylet',
);
