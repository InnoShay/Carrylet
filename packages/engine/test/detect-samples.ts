import type { ToolId } from '../src/contract.ts';

// Made-up samples. Each family is written the ways people really paste it.
const range = Array.from({ length: 25 }, (_, i) => i);
const key = (i: number) => 'AKIA' + String(i).padStart(2, '0').repeat(8);

const json = [
  (i: number) => `{"id": ${i}, "name": "item ${i}"}`,
  (i: number) => `[{"n":${i}},{"n":${i + 1}},]`,
  (i: number) => `{\n  "open": true,\n  'count': ${i}\n}`,
  (i: number) => `Here is the config:\n\n\`\`\`json\n{"port": ${3000 + i}}\n\`\`\`\n`,
];

const logs = [
  (i: number) =>
    `TypeError: Cannot read properties of undefined\n    at load (/srv/app/a.js:${i}:5)\n    at main (/srv/app/b.js:2:1)`,
  (i: number) =>
    `Traceback (most recent call last):\n  File "app.py", line ${i + 1}, in <module>\n    run()\nValueError: bad value`,
  (i: number) =>
    `java.lang.IllegalStateException: closed\n\tat com.shop.Cart.add(Cart.java:${i + 1})\n\tat com.shop.Main.main(Main.java:3)`,
  (i: number) =>
    Array.from(
      { length: 25 },
      (_, n) => `2026-12-13T10:${String(n).padStart(2, '0')}:00Z INFO job ${i} step ${n}`,
    ).join('\n'),
];

const tables = [
  (i: number) => `| Name | Qty |\n|---|---|\n| Tea | ${i} |\n| Rice | ${i + 1} |`,
  (i: number) => `name\tqty\tprice\ntea\t${i}\t40\nrice\t2\t90`,
  (i: number) => `name,qty,price\ntea,${i},40\nrice,2,90\nsalt,1,20`,
  (i: number) => `id;city;score\n${i};Pune;9\n${i + 1};Agra;7\n${i + 2};Kochi;8`,
];

const prose = [
  (i: number) => `## Step ${i}\n\nRun the **build** first.\n\n- one\n- two`,
  (i: number) => `**Answer ${i}:** use a map.\n\n\`\`\`js\nconst a = new Map();\n\`\`\``,
];

const secrets = [
  (i: number) => `AWS_ACCESS_KEY_ID=${key(i)}`,
  (i: number) => `please debug: password=Tr4ctor-${i}-Blue fails`,
];

const family = (tool: ToolId, makers: ((i: number) => string)[], count: number) =>
  makers.flatMap((make) =>
    range.slice(0, count).map((i): [ToolId, string] => [tool, make(i)]),
  );

export const samples: [ToolId, string][] = [
  ...family('fixJson', json, 15),
  ...family('logTrim', logs, 15),
  ...family('tableMove', tables, 15),
  ...family('cleanCopy', prose, 15),
  ...family('safePaste', secrets, 15),
];
