/** The chat sites protected from the start, and where each keeps its box and replies. */
export interface Site {
  name: string;
  match: string;
  composer: string;
  reply: string;
}

export const SITES: Record<string, Site> = {
  'chatgpt.com': {
    name: 'ChatGPT',
    match: 'https://chatgpt.com/*',
    composer: '#prompt-textarea, textarea, [contenteditable="true"]',
    reply: '[data-message-author-role="assistant"]',
  },
  'claude.ai': {
    name: 'Claude',
    match: 'https://claude.ai/*',
    composer: '[contenteditable="true"], textarea',
    reply: '[data-is-streaming], .font-claude-response',
  },
  'gemini.google.com': {
    name: 'Gemini',
    match: 'https://gemini.google.com/*',
    composer: 'rich-textarea [contenteditable="true"], textarea',
    reply: 'model-response, message-content',
  },
};

/** For a site the person added: any box that takes typing. */
export const OTHER: Site = {
  name: 'this site',
  match: '',
  composer: 'textarea, [contenteditable="true"], [contenteditable=""]',
  reply: '',
};

export const siteFor = (host: string): Site => SITES[host] ?? OTHER;
