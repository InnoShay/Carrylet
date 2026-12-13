export type ToolName =
  | 'clean-copy'
  | 'safe-paste'
  | 'what-changed'
  | 'fix-json'
  | 'table-mover'
  | 'log-trim'
  | 'chat-card';

export interface Route {
  path: string;
  title: string;
}

/** Only pages that work are listed. The build writes a real page for each. */
export const TOOL_ROUTES: Record<ToolName | 'app', Route> = {
  app: { path: '/app', title: 'Carrylet tools' },
  'clean-copy': { path: '/clean-copy', title: 'Clean Copy · Carrylet' },
  'safe-paste': { path: '/safe-paste', title: 'Safe Paste · Carrylet' },
  'what-changed': { path: '/what-changed', title: 'What Changed · Carrylet' },
  'fix-json': { path: '/fix-json', title: 'Fix JSON · Carrylet' },
  'table-mover': { path: '/table-mover', title: 'Table Mover · Carrylet' },
  'log-trim': { path: '/log-trim', title: 'Log Trim · Carrylet' },
  'chat-card': { path: '/chat-card', title: 'Chat Card · Carrylet' },
};
