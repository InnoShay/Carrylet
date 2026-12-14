import { lockPdf, tidyPdf, unlockPdf } from '@carrylet/files/qpdf';
import wasm from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url';

export interface QpdfRequest {
  op: 'lock' | 'unlock' | 'tidy';
  pdf: Uint8Array;
  password: string;
}
export type QpdfReply = { pdf: Uint8Array } | { problem: string };

addEventListener('message', async ({ data }: MessageEvent<QpdfRequest>) => {
  const { op, pdf, password } = data;
  try {
    const made = await (op === 'lock'
      ? lockPdf(wasm, pdf, password)
      : op === 'unlock'
        ? unlockPdf(wasm, pdf, password)
        : tidyPdf(wasm, pdf));
    postMessage({ pdf: made } satisfies QpdfReply);
  } catch (error) {
    postMessage({
      problem:
        error instanceof Error && error.name === 'FileProblem'
          ? error.message
          : 'This PDF could not be worked on.',
    } satisfies QpdfReply);
  }
});
