import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  site: 'https://www.klkettle.com',
  output: 'server',
  adapter: cloudflare(),
  trailingSlash: 'never',
  redirects: {
    // The feedback forms used to send people here, but the page no longer existed.
    '/talks-1': '/talks',
  },
});
