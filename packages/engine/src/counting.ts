/** The only things ever counted. No content, names or identifiers. */
export const SURFACES = ['web', 'extension', 'mac'] as const;
export const COUNTED_TOOLS = [
  'cleanCopy',
  'safePaste',
  'whatChanged',
  'fixJson',
  'logTrim',
  'tableMove',
  'chatCard',
  'shelf',
  'files',
] as const;
export const ACTIONS = [
  'run',
  'copy',
  'undo',
  'error',
  'download',
  'new',
  'returned',
] as const;
export const MAX_EVENTS = 50;

export type CountedTool = (typeof COUNTED_TOOLS)[number];
export type Action = (typeof ACTIONS)[number];
export interface CountEvent {
  surface: (typeof SURFACES)[number];
  tool: CountedTool;
  action: Action;
}
