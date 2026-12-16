import type { DockItem } from '@carrylet/ui';
import { TOOL_ROUTES, type ToolName } from './routes.ts';

const item = (id: ToolName, name: string, icon: DockItem['icon']) => ({
  id,
  name,
  icon,
  href: TOOL_ROUTES[id].path,
});

/** The nine tools, in the order every list shows them. */
export const ITEMS: (DockItem & { id: ToolName })[] = [
  item('clean-copy', 'Clean Copy', 'clean'),
  item('safe-paste', 'Safe Paste', 'safe'),
  item('what-changed', 'What Changed', 'diff'),
  item('fix-json', 'Fix JSON', 'json'),
  item('table-mover', 'Table Mover', 'table'),
  item('log-trim', 'Log Trim', 'logs'),
  item('chat-card', 'Chat Card', 'card'),
  item('screenshot-shelf', 'Screenshot Shelf', 'shots'),
  item('file-tools', 'File Tools', 'files'),
];
