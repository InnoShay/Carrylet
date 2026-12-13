import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

/** Trusted values are kept only in this form, never as themselves. */
export function fingerprint(value: string, salt: string): string {
  return bytesToHex(sha256(utf8ToBytes(`${salt}\n${value}`)));
}
