export type ToolName = 'clean-copy' | 'safe-paste';

export interface Route {
  path: string;
  title: string;
}

/** Only pages that work are listed. The build writes a real page for each. */
export const TOOL_ROUTES: Record<ToolName | 'app', Route> = {
  app: { path: '/app', title: 'Carrylet tools' },
  'clean-copy': { path: '/clean-copy', title: 'Clean Copy · Carrylet' },
  'safe-paste': { path: '/safe-paste', title: 'Safe Paste · Carrylet' },
};
