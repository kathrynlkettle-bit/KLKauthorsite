// The Cloudflare adapter writes its build for the newer `cf` tool, and `npx wrangler deploy`, the
// command Cloudflare runs by default, refuses to deploy while that folder exists. This moves the
// finished worker to `.deploy` and describes it to Wrangler, with settings read from the build.
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';

const build = '.deploy';
await rm(build, { recursive: true, force: true });
await rename('.cloudflare/output/v1/workers/default', build);
await rm('.cloudflare/output', { recursive: true });
const worker = JSON.parse(await readFile(`${build}/worker.config.json`, 'utf8'));
const bindings = Object.entries(worker.env ?? {});
const named = (type) => bindings.filter(([, b]) => b.type === type).map(([binding]) => ({ binding }));
const unknown = bindings.filter(([, b]) => !['kv', 'images', 'assets'].includes(b.type));
if (unknown.length) throw new Error(`Add these bindings to scripts/wrangler-config.mjs: ${unknown.map(([n]) => n)}`);

const config = {
  name: worker.name,
  main: `bundle/${worker.manifest.mainModule}`,
  compatibility_date: worker.compatibilityDate,
  compatibility_flags: worker.compatibilityFlags,
  no_bundle: true,
  rules: [{ type: 'ESModule', globs: ['**/*.mjs', '**/*.js'] }],
  workers_dev: true,
  // Puts this site in front of Wix on the real address. It must stay a route: a custom domain would
  // replace Wix's DNS record and break the checkout. Remove this line and deploy to go back to Wix.
  routes: [{ pattern: 'www.klkettle.com/*', zone_name: 'klkettle.com' }],
  kv_namespaces: named('kv'),
  images: named('images')[0],
  // Cloudflare builds branches other than the live one with `wrangler preview`, which needs this.
  previews: { images: named('images')[0] },
  assets: { directory: 'assets', ...named('assets')[0] },
};
await writeFile(`${build}/wrangler.json`, JSON.stringify(config, null, 2));
await mkdir('.wrangler/deploy', { recursive: true });
await writeFile('.wrangler/deploy/config.json', JSON.stringify({ configPath: `../../${build}/wrangler.json` }));
