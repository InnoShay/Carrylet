import { describe, expect, it } from 'vitest';
import type { LogTrimOptions } from '../src/contract.ts';
import { logTrim } from '../src/log-trim/log-trim.ts';

function trim(text: string, options: Omit<LogTrimOptions, 'tool'> = {}) {
  const out = logTrim({ text, options: { tool: 'logTrim', ...options } });
  if ('error' in out) throw new Error(out.detail);
  return out;
}

const noise = (n: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `2026-03-01T10:00:${String(i % 60).padStart(2, '0')}Z GET /health 200 in ${i}ms`,
  );

const NODE = [
  ...noise(150),
  '\u001b[33mWarning: cache is cold\u001b[0m',
  ...noise(100),
  "TypeError: Cannot read properties of undefined (reading 'id')",
  '    at getUser (/app/src/users.js:14:22)',
  ...Array.from(
    { length: 40 },
    (_, i) =>
      `    at Layer.handle (/app/node_modules/express/lib/router/layer.js:${i}:5)`,
  ),
  '    at handler (/app/src/routes.js:8:3)',
  ...noise(200),
  'Error: request failed',
  'Caused by: ConnectionRefused: db:5432',
  ...noise(50),
].join('\n');

describe('a Node log', () => {
  const out = trim(NODE);

  it('keeps the errors, the cause and your own lines', () => {
    for (const line of [
      'TypeError: Cannot read',
      '/app/src/users.js:14:22',
      '/app/src/routes.js:8:3',
      'Error: request failed',
      'Caused by: ConnectionRefused',
    ]) {
      expect(out.text).toContain(line);
    }
  });

  it('shrinks by at least 70 percent', () => {
    expect(out.stats.after ?? Infinity).toBeLessThan((out.stats.before ?? 0) * 0.3);
  });

  it('says what it did', () => {
    expect(out.text.split('\n')[0]).toMatch(
      /^Trimmed from [\d,]+ lines to [\d,]+\. [\d,]+ repeats folded, 40 library frames folded\. Ask for the full log if you need it\.$/,
    );
  });

  it('strips colour codes and keeps warnings at medium only', () => {
    expect(out.text).toContain('Warning: cache is cold');
    expect(out.text).not.toContain('\u001b');
    expect(trim(NODE, { size: 'short' }).text).not.toContain('cache is cold');
  });

  it('lists each distinct error', () => {
    expect(out.warnings).toContain(
      "TypeError: Cannot read properties of undefined (reading 'id')",
    );
  });

  it('can open a fold', () => {
    const fold = out.changes.find((change) => change.reason.includes('library'));
    expect(fold?.before).toContain('node_modules');
  });
});

describe('other logs', () => {
  it('keeps a Python cause far above the last error', () => {
    const log = [
      'Traceback (most recent call last):',
      '  File "/srv/app/main.py", line 4, in run',
      '    load()',
      '  File "/usr/lib/python3.12/site-packages/lib/core.py", line 9, in load',
      '    raise KeyError(name)',
      "KeyError: 'token'",
      ...noise(400),
      'RuntimeError: shutting down',
    ].join('\n');
    const out = trim(log, { size: 'short' }).text;
    expect(out).toContain("KeyError: 'token'");
    expect(out).toContain('/srv/app/main.py');
    expect(out).toContain('RuntimeError: shutting down');
    expect(out).not.toContain('site-packages');
  });

  it('keeps every "Caused by" in Java and folds its library frames', () => {
    const log = [
      'Exception in thread "main" java.lang.IllegalStateException: boot failed',
      '\tat com.acme.App.start(App.java:10)',
      ...Array.from(
        { length: 30 },
        (_, i) => `\tat org.springframework.boot.Run.go(Run.java:${i})`,
      ),
      'Caused by: java.io.IOException: disk full',
      '\tat java.base/java.io.FileOutputStream.write(Native Method)',
      ...noise(300),
    ].join('\n');
    const out = trim(log).text;
    expect(out).toContain('com.acme.App.start');
    expect(out).toContain('Caused by: java.io.IOException: disk full');
    expect(out).not.toContain('org.springframework');
  });

  it('keeps only the last state of a progress line', () => {
    expect(trim('10%\r50%\r100% done', { size: 'full' }).text).toContain('100% done');
    expect(trim('10%\r50%\r100% done', { size: 'full' }).text).not.toContain('50%');
  });
});

describe('plain cases', () => {
  it('leaves a short log alone', () => {
    const out = trim('one\ntwo\nError: x');
    expect(out.text).toBe('one\ntwo\nError: x');
    expect(out.warnings).toContain('This log is already short.');
  });

  it('keeps the start and end when there is no error', () => {
    const log = Array.from(
      { length: 500 },
      (_, i) =>
        `step ${'abcdefghij'[i % 10]}${'klmnopqrst'[Math.floor(i / 10) % 10]}${'uvwxy'[Math.floor(i / 100)]} finished`,
    ).join('\n');
    const out = trim(log);
    expect(out.warnings).toContain('No clear error. Kept the start and end.');
    expect(out.text).toContain('step aku finished');
    expect(out.text).toContain('step jty finished');
    expect(out.stats.after ?? Infinity).toBeLessThan(60);
  });

  it('adds the question as the first line and estimates tokens', () => {
    const out = trim(NODE, { question: 'Why does it crash?' });
    expect(out.text.startsWith('Why does it crash?\n\n')).toBe(true);
    expect(out.stats.tokens).toBe(Math.ceil(out.text.length / 4));
  });

  it.each([
    'a'.repeat(1_000_000),
    'at '.repeat(200_000),
    '\u001b['.repeat(100_000),
    'Error '.repeat(100_000),
    'x\n'.repeat(200_000),
  ])('answers quickly on hostile text %#', (text) => {
    const started = performance.now();
    trim(text);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});

describe('a log in no known shape', () => {
  const plain = Array.from({ length: 80 }, (_, i) => `worker picked item ${i}`).join(
    '\n',
  );

  it('says that only repeats and error words were used', () => {
    expect(trim(plain).warnings).toContain(
      'Unknown format. Only repeats and error words were used.',
    );
  });

  it('says nothing of the kind when lines carry times, levels or stacks', () => {
    for (const line of [
      '2026-03-01T10:00:00Z started',
      '12:30:01 started',
      'INFO started',
      'npm warn deprecated thing',
      'E/AndroidRuntime: stopped',
      '    at run (/app/a.js:1:1)',
      "/src/App.swift:4:9: error: cannot find 'x' in scope",
      '** BUILD SUCCEEDED **',
      '#7 1.345 fetching',
      'Step 1/5 : FROM node:24',
      '> Task :app:compileDebugKotlin',
      'BUILD SUCCESSFUL in 4s',
      'Collecting requests',
      'Successfully installed requests-2.0',
      'app.js:12 Failed to load resource: 404',
      'load@http://localhost/app.js:1:5',
    ]) {
      expect(trim(`${line}\n${plain}`).warnings).not.toContain(
        'Unknown format. Only repeats and error words were used.',
      );
    }
  });
});

describe('logs from several processes', () => {
  const mixed = Array.from({ length: 60 }, (_, i) => [
    `web_1  | 10:00:${String(i).padStart(2, '0')} GET /health 200`,
    `db_1   | 10:00:${String(i).padStart(2, '0')} checkpoint complete`,
  ]).flat();
  mixed.splice(
    60,
    0,
    'web_1  | TypeError: boom',
    'db_1   | 10:00:30 checkpoint starting',
    'web_1  |     at getUser (/app/src/users.js:14:22)',
    'web_1  |     at Layer.handle (/app/node_modules/express/layer.js:9:5)',
    'web_1  |     at Route.run (/app/node_modules/express/route.js:3:1)',
  );

  it('keeps each process together, under its name', () => {
    const { text } = trim(mixed.join('\n'));
    const web = text.indexOf('\n[web_1]\n');
    const db = text.indexOf('\n[db_1]\n');
    expect(web).toBeGreaterThan(0);
    expect(db).toBeGreaterThan(web);
    // The stack is whole although another process wrote in the middle of it.
    expect(text).toContain(
      'TypeError: boom\n    at getUser (/app/src/users.js:14:22)\n[2 library frames folded]',
    );
    expect(text.slice(web, db)).not.toContain('checkpoint');
  });

  it('points each fold at where it began in the pasted log', () => {
    const input = mixed.join('\n');
    for (const change of trim(input).changes)
      expect(input.split('\n')[(change.line ?? 0) - 1]).toContain(
        change.before.split('\n')[0],
      );
  });

  it('does not take levels or table cells for process names', () => {
    const level = (i: number) => `INFO     | app.worker:run - step ${i}`;
    const loguru = Array.from({ length: 200 }, (_, i) => level(i));
    loguru.splice(100, 0, 'ERROR    | app.db:connect - connection refused');
    loguru.push('DEBUG    | app.db:close - done');
    const out = trim(loguru.join('\n'));
    expect(out.stats.errors).toBe(1);
    expect(out.text).not.toContain('\n[INFO]\n');

    for (const [a, b] of [
      ['GET  | /users | 200', 'POST | /users | 500'],
      ['alice | 3 | ok', 'bob   | 4 | ok'],
    ]) {
      const rows = Array.from({ length: 60 }, (_, i) => (i % 2 ? a : b));
      expect(trim(rows.join('\n')).text).not.toMatch(/\n\[(GET|POST|alice|bob)\]\n/);
    }
  });

  it('still groups when a banner comes first', () => {
    const { text } = trim(['Attaching to db-1, web-1', ...mixed].join('\n'));
    expect(text).toContain('Attaching to db-1, web-1\n[web_1]\n');
  });

  it('lists an error once when several processes report it', () => {
    const both = mixed.concat(
      'web_1  | Error: ECONNREFUSED db:5432',
      'db_1   | Error: ECONNREFUSED db:5432',
    );
    const { warnings } = trim(both.join('\n'));
    expect(new Set(warnings).size).toBe(warnings.length);
  });

  it('leaves levels in brackets and ordinary pipes alone', () => {
    const levels = Array.from({ length: 60 }, (_, i) => `[INFO] step ${i} | ok`);
    expect(trim(levels.join('\n')).text).not.toContain('\n[INFO]\n');
  });
});
