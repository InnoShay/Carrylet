import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('publish-release.sh', import.meta.url));

/** Runs a copy of the script with a stand-in for GitHub's tool, so nothing is sent. */
function publish(tag: string, files: Record<string, string>, built = 'now') {
  const root = mkdtempSync(join(tmpdir(), 'publish-'));
  for (const folder of ['bin', 'scripts', 'apps/web/src', 'built'])
    mkdirSync(join(root, folder), { recursive: true });
  copyFileSync(SCRIPT, join(root, 'scripts/publish-release.sh'));
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(root, 'built', name), text);
  writeFileSync(
    join(root, 'bin/gh'),
    `#!/bin/bash
echo "$*" >> "${root}/calls"
case "$1 $2" in
  api\\ *) echo now ;;
  "run list") [[ "$*" == *"--commit ${built}"* ]] && echo 7 ;;
  "run download") cp "${root}"/built/* "\${@: -1}" ;;
esac
`,
  );
  chmodSync(join(root, 'bin/gh'), 0o755);
  const out = spawnSync('bash', [join(root, 'scripts/publish-release.sh'), tag], {
    env: { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH}` },
    encoding: 'utf8',
  });
  let calls = '';
  try {
    calls = readFileSync(join(root, 'calls'), 'utf8');
  } catch {}
  return { code: out.status, said: out.stdout + out.stderr, calls };
}

const DMG = 'pretend disk image';
const BUILT = {
  'Carrylet.dmg': DMG,
  // sha256 of the line above.
  'Carrylet.dmg.sha256': '',
  'appcast.xml': '<rss/>',
  'carrylet-chrome.zip': 'zip',
  'carrylet-firefox.zip': 'zip',
  'release.json': '{}',
  'carrylet-python-arm64.zip': 'zip',
  'carrylet-python-x86_64.zip': 'zip',
};

describe('publish-release', () => {
  const sum = spawnSync('shasum', ['-a', '256'], { input: DMG, encoding: 'utf8' }).stdout;
  const good = { ...BUILT, 'Carrylet.dmg.sha256': sum.replace('-', 'Carrylet.dmg') };

  it('makes a draft, never a published release', () => {
    const out = publish('v1.2.3', good);
    expect(out.said).toContain('Draft made');
    expect(out.calls).toMatch(/release create v1\.2\.3 --draft --verify-tag/);
    for (const name of Object.keys(BUILT).filter((n) => n !== 'release.json'))
      expect(out.calls).toContain(`/${name}`);
  });

  it('makes nothing when a file is missing or the checksum is wrong', () => {
    const { 'appcast.xml': _, ...short } = good;
    for (const files of [short, { ...good, 'Carrylet.dmg': 'changed' }]) {
      const out = publish('v1.2.3', files);
      expect(out.code).not.toBe(0);
      expect(out.calls).not.toContain('release create');
    }
  });

  it('makes nothing from a build of what the tag used to point to', () => {
    const out = publish('v1.2.3', good, 'before');
    expect(out.code).not.toBe(0);
    expect(out.calls).not.toContain('release create');
  });

  it('refuses something that is not a version tag', () => {
    expect(publish('main', good).calls).toBe('');
  });
});
