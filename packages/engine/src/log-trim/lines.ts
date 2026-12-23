/** Reading single log lines: what each one is. */

// Colour and cursor codes. Each part is bounded, so it cannot run away.
const CODES =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: these codes start with a control character.
  /\u001b(?:\[[0-?]{0,32}[ -/]{0,8}[@-~]|\][^\u0007\u001b]{0,200}(?:\u0007|\u001b\\)|[@-_])/g;

/** Lines as a terminal would have left them on screen. */
export function cleanLines(text: string): string[] {
  return text
    .replace(CODES, '')
    .split('\n')
    .map((line) => {
      const ended = line.endsWith('\r') ? line.slice(0, -1) : line;
      // A carriage return redraws the line, so only the last drawing counts.
      return ended.slice(ended.lastIndexOf('\r') + 1).trimEnd();
    });
}

const ERROR =
  /(?:\b|[a-z])(?:Error|Exception)\b|\b(?:ERROR|FATAL|FAILED|FAILURE|PANIC)\b|^\s*(?:error|fatal|panic)\b|\bnpm ERR!|^E\/|❌|\bFailed to\b|BUILD FAILED|Traceback \(most recent|Segmentation fault|\bUnhandled\b/;
const WARNING = /\b(?:WARN|WARNING)\b|^\s*(?:warn|warning)\b|\bWarning:|^W\/|⚠/i;
const CAUSE =
  /^\s*(?:Caused by\b|\[cause\]|The above exception was the direct cause|During handling of the above exception)/i;
const FRAME =
  /^\s*(?:at\s+\S|File "[^"]{1,400}", line \d|\d{1,3}\s+\S+\s+0x[0-9a-f]+|#\d+\s+0x)/;
const LIBRARY =
  /node_modules|node:internal|\bnode:\w|site-packages|dist-packages|[/\\]lib[/\\]python|<frozen |^\s*at (?:java|javax|jdk|sun|kotlin|scala|android|androidx|dalvik|org\.(?:springframework|apache|hibernate|junit)|com\.(?:sun|google|android))[./]|[/\\](?:usr[/\\]lib|System[/\\]Library)[/\\]|\b(?:CoreFoundation|UIKitCore|libdispatch|libsystem)/;

// The name a tool such as Docker Compose puts before each process's lines.
const PREFIX = /^([A-Za-z][\w.-]{0,39}) {1,20}\| ?/;
// Words that start a line before a pipe without naming a process.
const NOT_A_NAME =
  /^(?:trace|debug|info|notice|success|warn|warning|error|fatal|critical|panic|get|post|put|patch|delete|head|options)$/i;
const MOST_PROCESSES = 12;

export interface Process {
  /** Empty when the log is from one process. */
  name: string;
  /** Its lines, without the name in front. */
  lines: string[];
  /** Where each of those lines is in the log as pasted. */
  at: number[];
}

/** The log split by process, when nearly every line says which one wrote it. */
export function byProcess(lines: string[]): Process[] {
  const whole = () => [{ name: '', lines, at: lines.map((_, i) => i) }];
  const found = new Map<string, Process>();
  // What a tool prints before any process has spoken, such as a list of them.
  const lead: Process = { name: '', lines: [], at: [] };
  let current = lead;
  let named = 0;
  let columns = 0;
  let filled = 0;
  for (const [i, line] of lines.entries()) {
    const match = PREFIX.exec(line);
    const name = match?.[1] ?? '';
    const prefixed = match && !NOT_A_NAME.test(name);
    if (line) filled++;
    if (prefixed) {
      named++;
      // Another pipe further on means this is a row of a table.
      if (line.includes(' | ', match[0].length)) columns++;
      current = found.get(name) ?? { name, lines: [], at: [] };
      found.set(name, current);
    }
    // A line with no name of its own carries on from the one above.
    current.lines.push(prefixed ? line.slice(match[0].length) : line);
    current.at.push(i);
  }
  const several = found.size > 1 && found.size <= MOST_PROCESSES;
  if (!several || named < filled * 0.8 || columns > named / 2) return whole();
  return lead.lines.length ? [lead, ...found.values()] : [...found.values()];
}

// What the common tools put on a line: times, levels, build and install words, places in scripts.
const KNOWN = [
  /\d{1,2}:\d{2}:\d{2}|\b(?:TRACE|DEBUG|INFO|WARN|WARNING|ERROR|FATAL)\b|^[VDIWEF]\//,
  /^\s*(?:npm|yarn|pnpm) |^#\d{1,4} |^Step \d{1,4}\/\d{1,4} |^> Task |\bBUILD (?:SUCCESSFUL|SUCCEEDED|FAILED)\b/,
  /^(?:Collecting|Downloading|Requirement already satisfied|Successfully installed) |: (?:error|warning|note): /,
  /\.(?:m?js|cjs|tsx?|jsx):\d{1,7}\b|^Traceback \(most recent/,
];

/** Whether the line looks like it came from a known kind of log. */
export function inKnownShape(line: string): boolean {
  const head = line.slice(0, 200);
  return FRAME.test(head) || KNOWN.some((shape) => shape.test(head));
}

export interface Kind {
  error: boolean;
  warning: boolean;
  cause: boolean;
  frame: boolean;
  library: boolean;
}

export function kindOf(line: string): Kind {
  // Long lines are judged by their start, which holds the level and message.
  const head = line.slice(0, 1000);
  const frame = FRAME.test(head);
  const cause = !frame && CAUSE.test(head);
  return {
    frame,
    cause,
    error: !frame && ERROR.test(head),
    warning: !frame && WARNING.test(head),
    library: frame && LIBRARY.test(head),
  };
}

/** The line with times, numbers and addresses blanked, to spot repeats. */
export function shapeOf(line: string): string {
  return line
    .slice(0, 500)
    .replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, '#')
    .replace(/\b(?:0x[0-9a-f]+|[0-9a-f]{12,})\b/gi, '#')
    .replace(/\d+/g, '#');
}
