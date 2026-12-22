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

/** The exact format where several share a kind, such as WAV and MP3. */
export function formatOf(kind: Kind, name: string, head: Uint8Array): string {
  if (kind !== 'audio' && kind !== 'video') return kind;
  const at = (from: number, to: number) =>
    String.fromCharCode(...head.subarray(from, to));
  if (at(0, 4) === 'RIFF') return 'wav';
  if (at(0, 3) === 'ID3') return 'mp3';
  if (at(4, 11) === 'ftypM4A') return 'm4a';
  return extensionOf(name);
}

export const isPicture = (kind: Kind): boolean =>
  ['png', 'jpg', 'gif', 'webp', 'avif', 'heic', 'bmp', 'tiff', 'svg'].includes(kind);

/** An encrypted PDF names its encryption in the open. */
export const isLockedPdf = (bytes: Uint8Array): boolean =>
  new TextDecoder('latin1').decode(bytes).includes('/Encrypt');

/** How a camera says a JPG should be turned. 1 means as it is stored. */
export function jpegTurn(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 2;
  while (at + 4 <= view.byteLength && view.getUint8(at) === 0xff) {
    const marker = view.getUint8(at + 1);
    const length = view.getUint16(at + 2);
    if (
      marker === 0xe1 &&
      at + 18 <= view.byteLength &&
      view.getUint32(at + 4) === 0x45786966
    ) {
      const start = at + 10;
      const little = view.getUint16(start) === 0x4949;
      const table = start + view.getUint32(start + 4, little);
      if (table + 2 > view.byteLength) return 1;
      const count = view.getUint16(table, little);
      for (let i = 0; i < count; i++) {
        const entry = table + 2 + i * 12;
        if (entry + 10 > view.byteLength) return 1;
        if (view.getUint16(entry, little) === 0x0112)
          return view.getUint16(entry + 8, little);
      }
      return 1;
    }
    // The picture itself starts here, so there is nothing more to read.
    if (marker === 0xda || length < 2) return 1;
    at += 2 + length;
  }
  return 1;
}
