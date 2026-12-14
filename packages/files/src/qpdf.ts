import createQpdf from '@neslinesli93/qpdf-wasm';
import { FileProblem } from './errors.ts';
import { isLockedPdf } from './kinds.ts';

interface Qpdf {
  callMain: (args: string[]) => number;
  FS: {
    writeFile: (path: string, bytes: Uint8Array) => void;
    readFile: (path: string) => Uint8Array;
  };
}

type Factory = (options: {
  locateFile: () => string;
  print: (line: string) => void;
  printErr: (line: string) => void;
}) => Promise<Qpdf>;

/** Qpdf runs inside the page, so its arguments never reach a system command line. */
async function call(wasm: string, input: Uint8Array, args: string[]) {
  const quiet = () => {};
  const qpdf = await (createQpdf as unknown as Factory)({
    locateFile: () => wasm,
    print: quiet,
    printErr: quiet,
  });
  qpdf.FS.writeFile('/in.pdf', input);
  return { qpdf, code: qpdf.callMain(args) };
}

async function run(
  wasm: string,
  input: Uint8Array,
  options: string[],
  password?: string,
): Promise<Uint8Array> {
  const given = password === undefined ? [] : [`--password=${password}`];
  const { qpdf, code } = await call(wasm, input, [
    ...given,
    ...options,
    '/in.pdf',
    '/out.pdf',
  ]);
  // 3 means it worked and had something to remark on.
  if (code === 0 || code === 3) return qpdf.FS.readFile('/out.pdf');
  // Qpdf answers a wrong password and a damaged file alike.
  throw new FileProblem(
    password !== undefined && isLockedPdf(input)
      ? 'That password is not right, or the file is damaged.'
      : 'This PDF could not be read. It may be damaged.',
  );
}

/** `opening` is what a reader must type; it differs from the owner's only in tests. */
export const lockPdf = (
  wasm: string,
  pdf: Uint8Array,
  password: string,
  opening = password,
) =>
  run(wasm, pdf, [
    '--encrypt',
    `--user-password=${opening}`,
    `--owner-password=${password}`,
    '--bits=256',
    '--',
  ]);

export const unlockPdf = (wasm: string, pdf: Uint8Array, password: string) =>
  run(wasm, pdf, ['--decrypt'], password);

/** Packs the file again without touching what is in it. */
export const tidyPdf = (wasm: string, pdf: Uint8Array) =>
  run(wasm, pdf, [
    '--object-streams=generate',
    '--recompress-flate',
    '--compression-level=9',
  ]);
