/** What a file is, decided by its first bytes before its name. */
export type Kind =
  | 'png'
  | 'jpg'
  | 'gif'
  | 'webp'
  | 'avif'
  | 'heic'
  | 'bmp'
  | 'tiff'
  | 'svg'
  | 'pdf'
  | 'docx'
  | 'zip'
  | 'markdown'
  | 'html'
  | 'csv'
  | 'json'
  | 'yaml'
  | 'text'
  | 'audio'
  | 'video'
  | 'other';

export const HEAD_BYTES = 4096;

const BY_EXTENSION: Record<string, Kind> = {
  md: 'markdown',
  markdown: 'markdown',
  html: 'html',
  htm: 'html',
  csv: 'csv',
  tsv: 'csv',
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  txt: 'text',
  log: 'text',
  svg: 'svg',
  m4a: 'audio',
  mp3: 'audio',
  wav: 'audio',
  aiff: 'audio',
  aif: 'audio',
  flac: 'audio',
  ogg: 'audio',
  aac: 'audio',
  mp4: 'video',
  mov: 'video',
  webm: 'video',
  mkv: 'video',
};

export const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
};

export function kindOf(name: string, head: Uint8Array): Kind {
  const extension = extensionOf(name);
  const has = (text: string, at = 0) =>
    [...text].every((mark, i) => head[at + i] === mark.charCodeAt(0));
  if (has('\x89PNG')) return 'png';
  if (has('\xff\xd8\xff')) return 'jpg';
  if (has('GIF8')) return 'gif';
  if (has('RIFF') && has('WEBP', 8)) return 'webp';
  if (has('RIFF') && has('WAVE', 8)) return 'audio';
  if (has('%PDF-')) return 'pdf';
  if (has('PK\x03\x04') || has('PK\x05\x06'))
    return extension === 'docx' ? 'docx' : 'zip';
  if (has('ftyp', 4)) {
    const brand = String.fromCharCode(...head.subarray(8, 12));
    if (brand === 'avif' || brand === 'avis') return 'avif';
    if (['heic', 'heix', 'heif', 'mif1', 'msf1', 'hevc'].includes(brand)) return 'heic';
    return brand.startsWith('M4A') ? 'audio' : 'video';
  }
  if (has('II*\x00') || has('MM\x00*')) return 'tiff';
  if (has('BM') && extension === 'bmp') return 'bmp';
  if (has('ID3') || has('fLaC') || has('OggS') || has('FORM')) return 'audio';
  if (has('\x1a\x45\xdf\xa3')) return 'video';
  const named = BY_EXTENSION[extension];
  if (named) return named;
  // A text file holds no zero bytes.
  return head.length > 0 && !head.includes(0) ? 'text' : 'other';
}

export const isPicture = (kind: Kind): boolean =>
  ['png', 'jpg', 'gif', 'webp', 'avif', 'heic', 'bmp', 'tiff', 'svg'].includes(kind);
