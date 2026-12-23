import { z } from 'zod';

const listingSchema = z.record(
  z.string(),
  z.array(
    z.object({
      name: z.string(),
      versions: z.array(z.string()),
      homepage: z.string().optional(),
    }),
  ),
);

const bundledSchema = z.array(
  z.object({ name: z.string(), version: z.string(), identifier: z.string().optional() }),
);

export interface ShippedPackage {
  name: string;
  versions: string[];
  licence: string;
  homepage: string;
}

/** Turns the output of `pnpm licenses list --json` into one sorted list. */
export function readPackages(listing: unknown): ShippedPackage[] {
  return Object.entries(listingSchema.parse(listing))
    .flatMap(([licence, packages]) =>
      packages.map(({ name, versions, homepage = '' }) => ({
        name,
        versions,
        licence,
        homepage,
      })),
    )
    .filter(({ name }) => !name.startsWith('@carrylet/'))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

// Listed as a dependency, but used only by another library's command-line tool.
const COMMAND_LINE_ONLY = new Set(['argparse']);

/**
 * The PDF reader's optional drawing library for Node. A browser has its own, and
 * which variant is installed depends on the machine.
 */
const NODE_ONLY = /^@napi-rs\/canvas(?:-|$)/;

/**
 * A library listed only as a development dependency still ships if app code
 * imports it, so the bundler's own list is checked too.
 */
export function addBundled(listed: ShippedPackage[], bundled: unknown): ShippedPackage[] {
  const parsed = bundledSchema.parse(bundled);
  const inBundle = new Set(parsed.map(({ name }) => name));
  const shipped = listed.filter(
    ({ name }) =>
      inBundle.has(name) || !(COMMAND_LINE_ONLY.has(name) || NODE_ONLY.test(name)),
  );
  // Another version of a listed library may carry another licence.
  const known = new Set(
    shipped.flatMap(({ name, versions, licence }) =>
      versions.map((version) => `${name}@${version} ${licence}`),
    ),
  );
  const missed = parsed
    .filter(
      ({ name, version, identifier = 'Unknown' }) =>
        !known.has(`${name}@${version} ${identifier}`),
    )
    .map(({ name, version, identifier = 'Unknown' }) => ({
      name,
      versions: [version],
      licence: identifier,
      homepage: '',
    }));
  return [...shipped, ...missed].sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

const addonSchema = z.array(z.object({ name: z.string(), licence: z.string() }));
export type AddonPart = z.infer<typeof addonSchema>[number];
export const readAddonParts = (listing: unknown) => addonSchema.parse(listing);

function renderAddon(parts: AddonPart[]): string {
  if (parts.length === 0) return '';
  const rows = parts.map(({ name, licence }) => `| ${name} | ${licence} |`);
  return `
## Mac Python add-on

Downloaded only if you ask for it. It holds these. Python
is the build from https://github.com/astral-sh/python-build-standalone, which leaves out the GPL
libraries and also contains C libraries under their own licences.

| Part | Licence |
|---|---|
${rows.join('\n')}
`;
}

export function renderReport(
  packages: ShippedPackage[],
  addon: AddonPart[] = [],
): string {
  const intro = '# Third-party licences\n\nWritten by `pnpm run licences`.\n\n';
  if (packages.length === 0) return `${intro}No third-party packages are shipped yet.\n`;
  const rows = packages.map(
    ({ name, versions, licence, homepage }) =>
      `| ${name} | ${versions.join(', ')} | ${licence} | ${homepage} |`,
  );
  // A library inside a library is not in the package list, so it is named here.
  const inside = packages.some(({ name }) => name === '@mediabunny/mp3-encoder')
    ? '\n`@mediabunny/mp3-encoder` contains the LAME 3.100 MP3 encoder (LGPL, https://lame.sourceforge.io),\nshipped as a separate file that loads only when an MP3 is made. Licence text:\nhttps://www.gnu.org/licenses/old-licenses/lgpl-2.0.html. Source of LAME:\nhttps://sourceforge.net/projects/lame/files/lame/3.100/. How it is built, so it can be rebuilt\nand swapped: https://github.com/Vanilagy/mediabunny/tree/main/packages/mp3-encoder\n'
    : '';
  const mac =
    '\n## Mac app\n\nSparkle 2.10.1 (MIT, https://github.com/sparkle-project/Sparkle) installs updates.\n';
  return `${intro}| Package | Version | Licence | Source |\n|---|---|---|---|\n${rows.join('\n')}\n${inside}${mac}${renderAddon(addon)}`;
}
