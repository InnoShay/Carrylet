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

export function renderReport(packages: ShippedPackage[]): string {
  const intro = '# Third-party licences\n\nWritten by `pnpm run licences`.\n\n';
  if (packages.length === 0) return `${intro}No third-party packages are shipped yet.\n`;
  const rows = packages.map(
    ({ name, versions, licence, homepage }) =>
      `| ${name} | ${versions.join(', ')} | ${licence} | ${homepage} |`,
  );
  return `${intro}| Package | Version | Licence | Source |\n|---|---|---|---|\n${rows.join('\n')}\n`;
}
