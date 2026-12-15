import raw from './release.json';

export interface Release {
  version: string;
  bytes: number;
  sha256: string;
}

/** Filled in by the owner once a release is published; until then there is none. */
export const release = raw as unknown as Release | null;
