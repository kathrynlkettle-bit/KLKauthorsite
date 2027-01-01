// This site runs in front of the Wix site at the same address. Anything it has no page for is
// passed to Wix: the checkout (/__ecom), downloads Wix stores (/_files), /dev with its password.
import { defineMiddleware } from 'astro:middleware';

async function fromWix({ request, url, site }: { request: Request; url: URL; site?: URL }) {
  const target = new URL(url.pathname + url.search, site);
  // On www.klkettle.com itself, Cloudflare sends this straight to Wix and not back to this site.
  const response = await fetch(new Request(target, request), { redirect: 'manual' });
  return new Response(response.body, response);
}

export const onRequest = defineMiddleware(async (context, next) => {
  let response = await next();
  if (response.status === 404) {
    const wix = await fromWix(context).catch((e) => console.error('wix', context.url.pathname, e));
    if (wix && wix.status !== 404) response = wix;
  }
  // Keep preview copies of the site out of search engines.
  if (context.url.host !== context.site?.host) response.headers.set('X-Robots-Tag', 'noindex');
  return response;
});
