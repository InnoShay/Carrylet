import { isPicture, type Kind } from './kinds.ts';

export type Job = 'convert' | 'compress' | 'merge' | 'lock' | 'unlock';
export const JOBS: Job[] = ['convert', 'compress', 'merge', 'lock', 'unlock'];

/** Exact loses nothing, Good keeps the content, Approximate keeps the text only. */
export type Label = 'Exact' | 'Good' | 'Approximate';

export interface Offer {
  id: string;
  name: string;
  label: Label;
  note?: string;
}

export interface Picked {
  kind: Kind;
  /** A PDF or zip that asks for a password. */
  locked?: boolean;
  /** Tells apart formats that share a kind, such as WAV and M4A. */
  format?: string;
}

/** What this browser can encode. Anything it cannot is left out. */
export interface Can {
  aac: boolean;
  mp4: boolean;
  webm: boolean;
}

const offer = (id: string, name: string, label: Label, note?: string): Offer =>
  note ? { id, name, label, note } : { id, name, label };

const REDRAWN = 'Location and camera details are left out.';
const ON_WHITE =
  'See-through parts become white. Location and camera details are left out.';
const SHRUNK = `At Small, big photos also get fewer pixels. ${REDRAWN}`;
const WORDS_ONLY = 'The text is kept. The layout is not.';

const picture = (kind: Kind): Offer[] => [
  offer('to-png', 'PNG', 'Good', REDRAWN),
  offer('to-jpg', 'JPG', 'Good', ON_WHITE),
  ...(['png', 'jpg'].includes(kind)
    ? [
        offer('to-webp', 'WebP', 'Good', REDRAWN),
        offer('to-avif', 'AVIF', 'Good', REDRAWN),
      ]
    : []),
  ...(['png', 'jpg'].includes(kind) ? [offer('to-pdf', 'PDF', 'Exact')] : []),
];

function targets(kind: Kind, can: Can): Offer[] {
  switch (kind) {
    case 'png':
    case 'jpg':
    case 'gif':
    case 'webp':
    case 'avif':
    case 'bmp':
    case 'svg':
    case 'heic':
      return picture(kind);
    case 'pdf':
      return [
        offer('pdf-png', 'PNG pictures of the pages', 'Good'),
        offer('pdf-jpg', 'JPG pictures of the pages', 'Good'),
        offer('pdf-text', 'Text', 'Good', 'Scanned pages have no text to take.'),
        offer('pdf-markdown', 'Markdown', 'Approximate', WORDS_ONLY),
        offer('pdf-docx', 'Word', 'Approximate', WORDS_ONLY),
      ];
    case 'docx': {
      const note =
        'Headings, lists, tables and links are kept. Pictures and styling are not.';
      return [
        offer('docx-html', 'HTML', 'Good', note),
        offer('docx-markdown', 'Markdown', 'Good', note),
        offer('docx-text', 'Text', 'Good', note),
      ];
    }
    case 'markdown':
      return [
        offer('md-html', 'HTML', 'Exact'),
        offer('md-docx', 'Word', 'Good'),
        offer('md-pdf', 'PDF', 'Good', 'Opens the print window. Choose Save as PDF.'),
      ];
    case 'csv':
      return [
        offer('csv-json', 'JSON', 'Exact'),
        offer('csv-yaml', 'YAML', 'Exact'),
        offer('csv-markdown', 'Markdown table', 'Exact'),
      ];
    case 'json':
      return [
        offer('json-csv', 'CSV', 'Exact', 'For a list of flat records.'),
        offer('json-yaml', 'YAML', 'Exact'),
        offer('json-markdown', 'Markdown table', 'Exact', 'For a list of flat records.'),
      ];
    case 'yaml':
      return [
        offer('yaml-json', 'JSON', 'Exact', 'Comments are left out.'),
        offer('yaml-csv', 'CSV', 'Exact', 'For a list of flat records.'),
        offer('yaml-markdown', 'Markdown table', 'Exact', 'For a list of flat records.'),
      ];
    case 'audio':
    case 'video': {
      const sound = [
        offer('to-mp3', 'MP3', 'Good'),
        offer('to-wav', 'WAV', 'Good'),
        ...(can.aac ? [offer('to-m4a', 'M4A', 'Good')] : []),
      ];
      if (kind === 'audio') return sound;
      return [
        ...(can.mp4 ? [offer('to-mp4', 'MP4', 'Good')] : []),
        ...(can.webm ? [offer('to-webm', 'WebM', 'Good')] : []),
        ...sound,
      ];
    }
    default:
      return [];
  }
}

/** Only what every one of the files can become. */
function conversions(files: Picked[], can: Can): Offer[] {
  const [first, ...rest] = files.map(({ kind }) => targets(kind, can));
  // A format every file is already in would change nothing.
  const done = (id: string) =>
    files.every(({ kind, format = kind }) => id === `to-${format}`);
  return (first ?? []).filter(
    (one) =>
      !done(one.id) && rest.every((list) => list.some((other) => other.id === one.id)),
  );
}

const SHRINKABLE: Kind[] = ['png', 'jpg', 'webp'];

function compressions(files: Picked[], can: Can): Offer[] {
  const all = (test: (kind: Kind) => boolean) => files.every(({ kind }) => test(kind));
  return [
    ...(all((kind) => SHRINKABLE.includes(kind))
      ? [offer('shrink-picture', 'Shrink pictures', 'Good', SHRUNK)]
      : []),
    ...(all((kind) => kind === 'pdf')
      ? [
          offer('pdf-tidy', 'Tidy PDF', 'Exact', 'Often only a small gain.'),
          offer(
            'pdf-smallest',
            'Smallest PDF',
            'Approximate',
            'Pages become pictures. Text will no longer be selectable.',
          ),
        ]
      : []),
    ...(all((kind) => kind === 'audio')
      ? [offer('shrink-audio', 'Shrink audio', 'Good', 'Saved as MP3.')]
      : []),
    ...(all((kind) => kind === 'video') && can.mp4
      ? [offer('shrink-video', 'Shrink video', 'Good', 'Saved as MP4.')]
      : []),
    // Last, because it rarely makes photos, sound or PDFs much smaller.
    offer('zip', 'Zip', 'Exact', 'Every byte is kept.'),
  ];
}

function merges(files: Picked[]): Offer[] {
  if (files.length < 2) return [];
  const all = (test: (kind: Kind) => boolean) => files.every(({ kind }) => test(kind));
  const only = (kind: Kind) => all((each) => each === kind);
  const flattened = (kind: Kind) =>
    kind === 'pdf' || kind === 'text' || kind === 'markdown' || isPicture(kind);
  return [
    ...(only('pdf') ? [offer('merge-pdf', 'One PDF', 'Exact')] : []),
    ...(all(isPicture)
      ? [
          offer('merge-pictures-pdf', 'One PDF', 'Good'),
          offer('merge-tall', 'One tall picture', 'Good'),
        ]
      : []),
    ...(only('markdown') ? [offer('merge-markdown', 'One Markdown file', 'Exact')] : []),
    ...(only('text') ? [offer('merge-text', 'One text file', 'Exact')] : []),
    ...(only('csv')
      ? [offer('merge-csv', 'One CSV', 'Exact', 'Columns are matched by name.')]
      : []),
    ...(only('json') ? [offer('merge-json', 'One JSON file', 'Exact')] : []),
    ...(!only('pdf') && !all(isPicture) && all(flattened)
      ? [offer('merge-mixed', 'One PDF', 'Good', 'Text pages become pictures.')]
      : []),
  ];
}

export function offersFor(job: Job, files: Picked[], can: Can): Offer[] {
  if (files.length === 0) return [];
  const locked = files.some((file) => file.locked);
  const all = (test: (file: Picked) => boolean) => files.every(test);
  if (job === 'unlock') {
    if (all((file) => file.kind === 'pdf' && file.locked === true)) {
      return [offer('unlock-pdf', 'Remove the PDF password', 'Exact')];
    }
    return files.length === 1 && files[0]?.kind === 'zip'
      ? [offer('unlock-zip', 'Open the zip', 'Exact')]
      : [];
  }
  // A locked file has to be opened before anything else can be done with it.
  if (locked)
    return job === 'compress'
      ? compressions(files, can).filter((each) => each.id === 'zip')
      : [];
  if (job === 'convert') return conversions(files, can);
  if (job === 'compress') return compressions(files, can);
  if (job === 'merge') return merges(files);
  return [
    // A PDF's own password opens in any reader, so it comes first.
    ...(all((file) => file.kind === 'pdf')
      ? [offer('lock-pdf', 'PDF password (AES-256)', 'Exact', 'Opens in any PDF reader.')]
      : []),
    offer(
      'lock-zip',
      'Locked zip (AES-256)',
      'Exact',
      'Windows cannot open it on its own; 7-Zip and Keka can. File names stay visible.',
    ),
  ];
}
