// Writes sitemap.xml from the pages in this repo, with each page's last-changed date from git.
// Run from the repo root after adding, removing or changing pages: node tools/sitemap.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://studiohgames.com';
const files = execFileSync('git', ['ls-files', '*index.html'], { encoding: 'utf8' }).trim().split('\n');
const today = new Date().toISOString().slice(0, 10);
const urls = [];
for (const f of files.sort()) {
  const html = readFileSync(f, 'utf8');
  if (/<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html)) continue; // private pages (admin, invite, gift)
  const path = '/' + f.replace(/index\.html$/, '');
  const canon = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1];
  if (canon && canon !== SITE + path) continue; // pages that point search engines elsewhere (hollowmere/download)
  let date = execFileSync('git', ['log', '-1', '--format=%cs', '--', f], { encoding: 'utf8' }).trim();
  try { execFileSync('git', ['diff', '--quiet', 'HEAD', '--', f]); } catch { date = today; } // edited, not yet committed
  urls.push(`  <url><loc>${SITE}${path}</loc><lastmod>${date || today}</lastmod></url>`);
}
writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
console.log(`sitemap.xml: ${urls.length} pages`);
