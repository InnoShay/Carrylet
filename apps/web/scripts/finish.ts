// Puts each page's words into its file, then writes the sitemap and the offline list.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Page {
  route: { path: string; title: string; description: string };
  file: string;
  image: string;
  body: string;
}

const dist = new URL('../dist/', import.meta.url).pathname;
const built = new URL('../dist-ssr/prerender.js', import.meta.url);
const { pages } = (await import(built.href)) as { pages: Page[] };
const site = (
  process.env.PUBLIC_SITE_URL || 'https://carrylet.luckyjournals.workers.dev'
).replace(/\/$/, '');
const attribute = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

for (const { route, file, image, body } of pages) {
  const at = join(dist, file);
  const title = attribute(route.title);
  const description = attribute(route.description);
  const address = `${site}${route.path}`;
  const head = [
    `<link rel="canonical" href="${address}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${address}">`,
    `<meta property="og:image" content="${site}/preview/${image}.png">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('');
  const html = readFileSync(at, 'utf8')
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(
      /(<meta\s+name="description"\s+content=")[^"]*/,
      (_, start) => start + description,
    )
    .replace('</head>', () => `${head}</head>`)
    // A small classic script, so that it runs before the first picture of the page.
    .replace(/<meta charset="utf-8"\s*\/?>/, (start) =>
      file === 'index.html' ? `${start}<script src="/boot.js"></script>` : start,
    )
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
  if (file === 'index.html' && !html.includes('/boot.js'))
    throw new Error('No place for the loader cover');
  if (!html.includes(body)) throw new Error(`No place for the words in ${file}`);
  writeFileSync(at, html);
}

const listed = pages.map((each) => each.route.path);
writeFileSync(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${listed.map((path) => `  <url><loc>${site}${path}</loc></url>`).join('\n')}
</urlset>
`,
);
writeFileSync(
  join(dist, 'robots.txt'),
  `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`,
);

// Pages are kept under their clean addresses; these files are never opened by the app itself.
const skip =
  /\.(?:html|map)$|^(?:sw\.js|_headers|licences\.json|notices-gitleaks\.txt|robots\.txt|sitemap\.xml)$|^preview\//;
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name).slice(dist.length))
  .filter((name) => !skip.test(name))
  .sort();
// Large libraries wait until a tool first needs them, or the person asks for them.
const heavy = (name: string) => /\.wasm$|^pdfjs\/|^assets\/lazy\/|pdf\.worker/.test(name);
const kept = [
  ...listed,
  ...files.filter((name) => !heavy(name)).map((name) => `/${name}`),
];
const later = files.filter(heavy).map((name) => `/${name}`);
const version = createHash('sha256');
for (const name of [...files, ...pages.map((each) => each.file)]) {
  version.update(name).update(readFileSync(join(dist, name)));
}
const worker = readFileSync(join(dist, 'sw.js'), 'utf8');
writeFileSync(
  join(dist, 'sw.js'),
  `const VERSION = '${version.digest('hex').slice(0, 12)}';\nconst FILES = ${JSON.stringify(kept)};\nconst LATER = ${JSON.stringify(later)};\n${worker}`,
);
rmSync(new URL('../dist-ssr/', import.meta.url), { recursive: true, force: true });
