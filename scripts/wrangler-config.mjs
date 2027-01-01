// The Cloudflare adapter writes its build for the `cf` tool. This describes the same build to
// Wrangler, so Cloudflare's default deploy command (`npx wrangler deploy`) works too.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const build = '.cloudflare/output/v1/workers/default';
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
  kv_namespaces: named('kv'),
  images: named('images')[0],
  assets: { directory: 'assets', ...named('assets')[0] },
};
await writeFile(`${build}/wrangler.json`, JSON.stringify(config, null, 2));
await mkdir('.wrangler/deploy', { recursive: true });
await writeFile('.wrangler/deploy/config.json', JSON.stringify({ configPath: `../../${build}/wrangler.json` }));
