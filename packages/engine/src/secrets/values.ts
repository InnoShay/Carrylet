// Decides whether what follows "password =" is a real value or code, a
// placeholder or ordinary writing.

const PLACEHOLDER =
  /^(?:[*x.•]+|<[^<>]*>|<[A-Za-z_ -]*|\{\{.*\}\}|\{[A-Za-z_.]*\}|\$\{[^}]*\}|\$\([^)]*\)|%[A-Za-z_]+%|%[sdv]|string|str|int|boolean|any|null|nil|none|undefined|true|false|required|optional|hidden|redacted|your[_ -].*|process\.env.*)$/i;

// $HOME or $password, but not a password that happens to start with "$".
const VARIABLE = /^\$(?:[A-Z_][A-Z0-9_]*|[a-z_]+)$/;

// Member access, a call or an index: code that reads a value, not the value.
const CODE =
  /^[A-Za-z_$][\w$]*(?:(?:\??\.[A-Za-z_$][\w$]*)+|(?:\??\.[A-Za-z_$][\w$]*)*(?:\(.*\)?|\[[^\n]*))$/;
const PASSWORD_NAME = /^[A-Za-z_]*(?:password|passwd|pwd)[A-Za-z_]*$/i;

export interface Context {
  key: string;
  separator: string;
  quoted: boolean;
  /** The text straight after the value. */
  after?: string;
  /** The value is the rest of an env or YAML line. */
  line?: boolean;
}

export function looksLikePassword(value: string, context: Context): boolean {
  const { key, separator, quoted, after = '', line } = context;
  if (PLACEHOLDER.test(value) || VARIABLE.test(value)) return false;
  if (quoted) return true;
  // PWD is also the shell's current folder.
  if (/^pwd$/i.test(key) && /^[/~]/.test(value)) return false;
  const code = value.replace(/[,;)}\]]+$/, '');
  if (CODE.test(value) || CODE.test(code)) return false;
  const assignment = separator.trim() === '=' && !separator.includes(' ');
  if (PASSWORD_NAME.test(code) && !assignment) return false;
  const colon = separator.includes(':') && !separator.includes('=');
  if (!colon) return true;
  // "password: it must be long" is a sentence, "password: swordfish" is not.
  const words = value.split(/\s+/);
  if (line && words.length > 1)
    return !words.every((word) => /^[A-Za-z'.,!?()-]+$/.test(word));
  return !(/^[A-Za-z]{1,12}$/.test(value) && /^ {1,3}[A-Za-z]/.test(after));
}
