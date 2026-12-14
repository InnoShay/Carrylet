import type { Kind } from '@carrylet/files/kinds';
import type { Clash } from '@carrylet/files/merge';
import type { Entry } from '@carrylet/files/zip';
import type { Level } from './media.ts';

export type { Level };

export interface Source {
  file: File;
  kind: Kind;
  locked: boolean;
}

export interface Settings {
  level: Level;
  password: string;
  headings: boolean;
  contents: boolean;
  /** For each JSON key that differs, the file whose value to keep. */
  picks: Record<string, string>;
}

export interface Outcome {
  outputs: Entry[];
  notes: string[];
  clashes: Clash[];
  /** A page to hand to the print window, for saving as PDF. */
  print?: string;
}
