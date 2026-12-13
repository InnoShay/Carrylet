export type ToolId =
  | 'cleanCopy'
  | 'safePaste'
  | 'whatChanged'
  | 'fixJson'
  | 'logTrim'
  | 'tableMove'
  | 'chatCard';

export type Destination =
  'whatsapp' | 'slack' | 'linkedin' | 'email' | 'docs' | 'github' | 'plain';

export interface CleanCopyOptions {
  tool: 'cleanCopy';
  destination: Destination;
  /** For Slack: the person types with markup instead of pasting formatted text. */
  slackMarkup?: boolean;
  removeChatter?: boolean;
  keyboardPunctuation?: boolean;
  removeCitations?: boolean;
  removeEmoji?: boolean;
}

export interface SafePasteOptions {
  tool: 'safePaste';
  personal?: 'mask' | 'highlight';
  /** The person's own words, always masked. */
  words?: string[];
  /** "Maybe" and highlighted values the person chose to mask. */
  include?: string[];
  /** Values the person unticked. */
  exclude?: string[];
  /** Salted fingerprints of values the person always trusts. */
  trusted?: { salt: string; fingerprints: string[] };
}

export interface WhatChangedOptions {
  tool: 'whatChanged';
  /** Treats lines that differ only in spacing as the same. Never used for Python. */
  ignoreFormatting?: boolean;
}

export interface FixJsonOptions {
  tool: 'fixJson';
  /** Spaces per level. 0 puts everything on one line. */
  indent?: number;
  sortKeys?: boolean;
  /** Which of several JSON blocks to work on. */
  block?: number;
  /** Leaves out the item that was cut off. */
  dropLast?: boolean;
  /** Chosen when a quote mark can be read two ways. */
  reading?: 'inside' | 'ends';
}

export interface LogTrimOptions {
  tool: 'logTrim';
  size?: 'short' | 'medium' | 'full';
  /** Lines kept around each error. */
  context?: number;
  /** The person's question, put first. */
  question?: string;
}

export type Options =
  | CleanCopyOptions
  | SafePasteOptions
  | WhatChangedOptions
  | FixJsonOptions
  | LogTrimOptions;

export interface Input {
  text: string;
  html?: string;
  /** The "after" text for What Changed. */
  second?: string;
  options?: Options;
}

export interface Change {
  kind: 'removed' | 'added' | 'altered' | 'masked';
  before: string;
  after: string;
  /** Offsets into the input. */
  start: number;
  end: number;
  reason: string;
  /** The line in the input, where a tool works by line. */
  line?: number;
  /** False means a guess, or a "maybe". */
  certain: boolean;
}

export interface Result {
  text: string;
  html?: string;
  changes: Change[];
  warnings: string[];
  stats: Record<string, number>;
}

export interface EngineError {
  error: 'TOO_LARGE' | 'NOT_THIS_KIND' | 'INTERNAL';
  detail: string;
}

export interface Vault {
  entries: { standIn: string; value: string; type: string }[];
  counters: Record<string, number>;
}
