import { fingerprint } from '@carrylet/engine/trust';
import { local, read, write } from '../storage.ts';

// Trusted values are remembered only as salted fingerprints, never as themselves.
const KEY = 'carrylet.trusted';

export interface Trusted {
  salt: string;
  fingerprints: string[];
}

export function loadTrusted(): Trusted {
  const saved = read(local, KEY) as Partial<Trusted> | null;
  if (typeof saved?.salt === 'string' && Array.isArray(saved.fingerprints)) {
    return { salt: saved.salt, fingerprints: saved.fingerprints };
  }
  return { salt: crypto.randomUUID(), fingerprints: [] };
}

export function trust(current: Trusted, value: string): Trusted {
  const next = {
    salt: current.salt,
    fingerprints: [...current.fingerprints, fingerprint(value, current.salt)],
  };
  write(local, KEY, next);
  return next;
}

export function untrust(current: Trusted, value: string): Trusted {
  const gone = fingerprint(value, current.salt);
  const next = {
    salt: current.salt,
    fingerprints: current.fingerprints.filter((item) => item !== gone),
  };
  write(local, KEY, next);
  return next;
}
