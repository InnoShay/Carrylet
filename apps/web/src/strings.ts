export const strings = {
  name: 'Carrylet',
  line: 'Small tools for the things you move between apps. Your content stays on your device.',
  status: 'Early version. Seven text tools work; more are being built.',
  open: 'Open in browser',

  onDevice: 'on this device',
  tools: 'Tools',
  theme: 'Switch light or dark',
  cursor: 'Turn the custom cursor on or off',
  search: 'Search tools and actions',
  away: 'Still on your device',
  dismiss: 'Close message',
  about: 'About Carrylet',
  source: 'Source code',
  report: 'Report a problem',
  howTo: 'How to',

  input: 'Your text',
  result: 'Result',
  paneTabs: 'Show',
  paste: 'Paste',
  clear: 'Clear',
  undo: 'Undo',
  cleared: 'Cleared.',
  nothingToPaste: 'The clipboard holds no text.',
  noMatches: 'Nothing matches.',
  toolFailed: 'This tool did not load. Your other tools still work.',
  reload: 'Reload',
  wordLimit: 'Only the first 4,000 words can be clicked. Use the words box for the rest.',
  showingFirst: (shown: number, all: number) => `Showing the first ${shown} of ${all}.`,
  pasteBlocked: 'The browser did not allow reading. Press Ctrl or Cmd and V in the box.',
  tryExample: 'Try an example',
  tooLarge: 'That file is over 20 MB. Choose a smaller one.',
  wrongFile: 'Drop a .txt, .md, .log, .json or .csv file.',

  working: 'Working',
  cancel: 'Cancel',
  cancelled: 'Stopped. Change the text to run it again.',
  failedTitle: 'That did not work',
  failed: 'Your text is still on the left. Change it and try again.',
  inputTooLarge: 'This is over 20 MB. Paste a smaller part.',
  waiting: 'Waiting for text',

  copy: 'Copy',
  copied: 'Copied.',
  copyByHand: 'Press Cmd or Ctrl and C. The result is selected for you.',
  download: 'Download',
  sendTo: 'Send to',
  suggestions: 'Also useful for this text',
  showList: 'Show list',
  hideList: 'Hide list',
} as const;

export const cleanCopyStrings = {
  title: 'Clean Copy',
  line: 'Paste anywhere without the mess.',
  placeholder: 'Paste an answer from a chat, or formatted text from a page',
  empty: 'The clean version appears as you paste.',
  destination: 'Where is it going?',
  destinations: {
    whatsapp: 'WhatsApp',
    slack: 'Slack',
    linkedin: 'LinkedIn',
    email: 'Gmail or Outlook',
    docs: 'Docs or Word',
    github: 'GitHub or Notion',
    plain: 'Plain',
  },
  copyFor: (name: string) => `Copy for ${name}`,
  slackMarkup: 'I type with markup',
  chatter: 'Remove chatter',
  punctuation: 'Keyboard punctuation',
  citations: 'Remove citations',
  emoji: 'Remove emoji',
  changes: (count: number) => (count === 1 ? '1 change' : `${count} changes`),
  characters: (count: number) => `${count} characters`,
  chatterFound: (count: number) =>
    count === 1 ? '1 chatter line found' : `${count} chatter lines found`,
  copyOriginal: 'Copy the original',
  example: 'A messy answer',
  exampleText:
    'Sure, here are the steps:\n\n## Ship it\n\n**Run** the `build` script, then:\n\n- set the *env* file\n- push to ~~master~~ main\n\n| Step | Time |\n|---|---|\n| Build | 2 min |\n\nLet me know if you need anything else.',
} as const;

export const safePasteStrings = {
  wordsToMask: 'Words you can mask',
  title: 'Safe Paste',
  line: 'Hide keys and personal details before you share.',
  placeholder: 'Paste what you want to share with a chat or a website',
  empty: 'Keys, passwords and emails are found on this device.',
  tabs: 'Safe Paste steps',
  mask: 'Mask',
  restore: 'Restore',
  personal: 'Mask personal details',
  words: 'Always mask these words, separated by commas',
  safe: 'Safe to share',
  summary: (count: number) =>
    count === 0
      ? 'Nothing masked'
      : `${count === 1 ? '1 thing' : `${count} things`} masked. The real values stay on this device.`,
  maybe: (count: number) => `${count} to check`,
  copy: 'Copy masked',
  kinds: {
    key: 'Key',
    password: 'Password or token',
    personal: 'Personal detail',
    word: 'Your word',
  },
  lineNumber: (line: number) => `line ${line}`,
  harmless: 'likely harmless',
  unsure: 'maybe',
  show: 'Show',
  hide: 'Hide',
  trust: 'Always trust',
  trusted: 'Trusted. It will be left as it is from now on.',
  exposed: 'If a real key was already shared, change it.',
  clickWords: 'Names are not detected. Click any word on the right to mask it.',
  maskWord: (word: string) => `Mask ${word}`,
  clearSession: 'Forget saved values',
  forgotten: 'Saved values forgotten.',
  replyInput: "The AI's reply",
  replyPlaceholder: 'Paste the reply that still has the stand-ins',
  restored: 'With real values',
  restoreEmpty: 'Real values go back where the stand-ins were.',
  returned: (count: number) => `${count} put back`,
  invented: (names: string) => `The reply has stand-ins that were never made: ${names}.`,
  putBack: (name: string) => `Put back ${name}`,
  copyRestored: 'Copy restored',
  example: 'A config with secrets',
} as const;

/** Built from pieces so that no key-shaped text is stored in the source. */
export const safePasteExample = () =>
  [
    'Why does this fail? The login works for ravi@acme.in',
    '',
    `AWS_ACCESS_KEY_ID=AKIA${'Q7'.repeat(8)}`,
    `DATABASE_URL=postgres://app:${'s3cr3t' + 'Pass'}@db.internal:5432/shop`,
    'password = os.environ["DB_PASSWORD"]',
  ].join('\n');

export const whatChangedStrings = {
  title: 'What Changed',
  line: 'See what a rewrite dropped.',
  before: 'Before',
  after: 'After',
  beforePlaceholder: 'Paste the version you had',
  afterPlaceholder: 'Paste the version you got back',
  result: 'Changes',
  empty: 'Paste both versions to see what is different.',
  ignore: 'Ignore formatting',
  count: (n: number) => (n === 1 ? '1 change' : `${n} changes`),
  summed: {
    functionsRemoved: (n: number) =>
      n === 1 ? '1 function removed' : `${n} functions removed`,
    importsRemoved: (n: number) =>
      n === 1 ? '1 import removed' : `${n} imports removed`,
    sentencesRemoved: (n: number) =>
      n === 1 ? '1 sentence removed' : `${n} sentences removed`,
    valuesChanged: (n: number) => (n === 1 ? '1 value changed' : `${n} values changed`),
    skipped: (n: number) => (n === 1 ? '1 skipped part' : `${n} skipped parts`),
  },
  example: 'A rewrite that lost things',
  removed: 'Removed:',
  added: 'Added:',
  movedFrom: 'Moved from here:',
  movedTo: 'Moved to here:',
  takeBack: 'Take back',
  afterLine: 'Put it after line',
  putItBack: 'Put it back',
  askAgain: 'Ask again (you can edit this)',
  copyNote: 'Copy the note',
} as const;

export const changedExample = {
  before:
    'const TIMEOUT = 30000;\n\nexport function save(user) {\n  try {\n    audit(user);\n    return db.put(user);\n  } catch (error) {\n    report(error);\n  }\n}\n\nexport function remove(id) {\n  return db.delete(id);\n}\n',
  after:
    'const TIMEOUT = 5000;\n\nexport function save(user) {\n  // ... rest of the code unchanged\n  return db.put(user);\n}\n',
} as const;

export const fixJsonStrings = {
  title: 'Fix JSON',
  line: 'Repair it, and see each repair.',
  placeholder: 'Paste JSON, or a whole answer or log that has some in it',
  empty: 'The fixed version appears as you paste.',
  layout: 'Layout',
  format: 'Format',
  shrink: 'Shrink',
  sortKeys: 'Sort keys',
  dropLast: 'Drop a cut-off item',
  block: 'JSON block',
  blockNumber: (n: number) => `Block ${n}`,
  view: 'View',
  textView: 'Text',
  treeView: 'Tree',
  repairView: 'Repairs',
  valid: 'Valid',
  repairs: (n: number) => (n === 1 ? '1 repair' : `${n} repairs`),
  noRepairs: 'Nothing needed repairing.',
  safe: 'Safe',
  guess: 'Guess',
  lineNumber: (n: number) => `line ${n}`,
  startOnly: 'Only the start is shown. Copy and Download include all of it.',
  search: 'Search keys and values',
  fold: 'Open or close',
  copyPath: 'Copy path',
  example: 'Broken JSON',
} as const;

export const jsonExample =
  'Here is the config:\n```json\n{\n  name: \'shop\',\n  "retries": 3,\n  "debug": True,\n  "limit": NaN, // change me\n  "tags": ["a", "b",],\n}\n```';

export const tableStrings = {
  wide: (shown: number, all: number) =>
    `Showing ${shown} of ${all} columns. Copy and download include all of them.`,
  title: 'Table Mover',
  line: 'Tables that survive the move.',
  placeholder: 'Paste a table from a chat, a sheet, a page or a file',
  result: 'Table',
  empty: 'The table appears as you paste.',
  none: 'No table found. Choose a separator to try again.',
  uneven: (n: number) =>
    n === 1
      ? '1 row has a different number of cells. It is marked.'
      : `${n} rows have a different number of cells. They are marked.`,
  huge: 'Over 5,000 rows: showing the first 200. Copy includes all.',
  guarded: (n: number) =>
    `${n === 1 ? '1 cell starts' : `${n} cells start`} like a formula. An apostrophe is added when copied, so nothing runs.`,
  excel:
    'Excel may change values when it opens a CSV file, and may drop this protection when it saves again. Merged cells are not supported.',
  separator: 'Separator',
  auto: 'Automatic',
  comma: 'Comma',
  semicolon: 'Semicolon',
  tab: 'Tab',
  pipe: 'Pipe',
  headings: 'First row is headings',
  table: 'Table',
  tableNumber: (n: number) => `Table ${n}`,
  size: (rows: number, columns: number) => `${rows} rows, ${columns} columns`,
  copySheet: 'Copy for Sheets or Docs',
  copyCsv: 'Copy CSV',
  copyMarkdown: 'Copy Markdown',
  copyJson: 'Copy JSON',
  downloadCsv: 'Download CSV',
  swap: 'Swap rows and columns',
  undoEdit: 'Undo edit',
  column: (n: number) => `Column ${n}`,
  sort: (name: string) => `Sort by ${name}`,
  drop: (name: string) => `Remove column ${name}`,
  cell: (row: number, column: number) => `Row ${row}, column ${column}`,
  example: 'A table from a chat',
} as const;

export const tableExample =
  '| ID | Name | Phone | Total |\n|----|------|-------|-------|\n| 007 | Ravi | 98765 43210 | -5 |\n| 012 | Meera | 91234 56789 | 1,200 |';

export const logStrings = {
  title: 'Log Trim',
  line: 'Cut a huge log down to what matters.',
  placeholder: 'Paste a log, or drop a .log file here',
  result: 'Trimmed log',
  empty: 'The trimmed log appears as you paste.',
  size: 'How much to keep',
  short: 'Short',
  medium: 'Medium',
  full: 'Full',
  context: (n: number) => `Lines around each error: ${n}`,
  question: 'Your question, added as the first line',
  lines: (before: number, after: number) => `${before} lines to ${after}`,
  tokens: (n: number) => `About ${n} tokens (an estimate: characters divided by 4).`,
  secrets: (n: number) =>
    `This result may hold ${n === 1 ? 'a key or personal detail' : `${n} keys or personal details`}. Mask before you share it.`,
  errors: (n: number) => (n === 1 ? '1 distinct error' : `${n} distinct errors`),
  folds: (n: number) => (n === 1 ? '1 fold' : `${n} folds`),
  fold: (line: number, label: string) => `Line ${line} ${label}`,
  example: 'A noisy server log',
} as const;

export const logExample = () =>
  [
    ...Array.from(
      { length: 60 },
      (_, i) => `10:00:${String(i).padStart(2, '0')} GET /health 200`,
    ),
    "TypeError: Cannot read properties of undefined (reading 'id')",
    '    at getUser (/app/src/users.js:14:22)',
    ...Array.from(
      { length: 12 },
      (_, i) => `    at Layer.handle (/app/node_modules/express/layer.js:${i}:5)`,
    ),
    ...Array.from(
      { length: 40 },
      (_, i) => `10:01:${String(i).padStart(2, '0')} GET /health 200`,
    ),
  ].join('\n');

export const cardStrings = {
  title: 'Chat Card',
  line: 'Share an answer as a tidy picture.',
  placeholder: 'Paste the answer you want to share',
  question: 'The question (optional)',
  result: 'Card',
  empty: 'The card appears as you paste.',
  size: 'Size',
  sizes: { square: 'Square', portrait: 'Portrait', story: 'Story', wide: 'Wide' },
  theme: 'Look',
  themes: {
    light: 'Light',
    dark: 'Dark',
    paper: 'Paper',
    terminal: 'Terminal',
    gradient: 'Gradient',
    minimal: 'Minimal',
  },
  mark: 'Small carrylet mark',
  slides: (n: number) => (n === 1 ? '1 slide' : `${n} slides`),
  split: (n: number) => `Split into ${n} slides.`,
  slide: (at: number, of: number) => `Slide ${at} of ${of}`,
  previous: 'Previous slide',
  next: 'Next slide',
  choose: 'Choose what to include',
  highlight: 'Highlight a sentence',
  none: 'None',
  alt: 'Suggested description for people who cannot see it',
  altStart: 'A card showing:',
  altHeld: 'The description is held back with the picture.',
  masked: 'Keys and personal details are masked on this card.',
  unmask: 'Undo masking',
  copyAlt: 'Copy the description',
  copy: 'Copy image',
  download: 'Download PNG',
  share: 'Share',
  blocked: 'This image would show a key. Mask it first.',
  hideThem: 'Mask it',
  showAnyway: 'It is safe, show it anyway',
  blank: 'This browser could not draw the picture.',
  noCopy: 'This browser cannot copy images. Download it.',
  noShare: 'This browser cannot share images. Download it.',
  proof: 'A card is not proof of what anyone or anything said.',
  image: 'image',
  example: 'An answer with code',
} as const;

export const cardExample =
  '## Why the list stays empty\n\nThe request runs before you are signed in. Wait for the session first.\n\n```js\nconst session = await getSession();\nif (!session) return; // nothing to load yet\nconst items = await load(session.id);\n```\n\n- Check the session\n- Then load the list';

export const settingsStrings = {
  destination: 'Clean Copy starts with',
  maskWords: 'Words Safe Paste always hides, separated by commas',
  trusted: (n: number) => (n === 1 ? '1 value is trusted.' : `${n} values are trusted.`),
  forgetTrusted: 'Forget them',
  theme: 'Light or dark',
  themes: { system: 'Follow device', light: 'Light', dark: 'Dark' },
  cursor: 'Custom cursor',
  counts: 'Count tool use anonymously',
  countsNote: 'Only totals: which tool and how often. Never your content.',
  export: 'Export settings',
  import: 'Import settings',
  clear: 'Clear everything',
  confirmClear: 'Press again to clear everything',
  cleared: 'Cleared.',
  imported: 'Settings imported.',
  badFile: 'That is not a Carrylet settings file.',
} as const;

export const appStrings = {
  install: 'Carrylet can be installed for quick access.',
  installAction: 'Install',
  update: 'A new version is ready.',
  offlineReady: 'Ready to use without a connection.',
  settings: 'Settings',
} as const;
