// Downloads keep the /_files/... addresses they had on the old site. The ones in public/_files
// are served before this runs; the rest (school resources, posters) are still stored by Wix.
import { defineMiddleware } from 'astro:middleware';
import { WIX_FILES } from './lib/wix';

export const onRequest = defineMiddleware(async (context, next) => {
  const file = context.url.pathname.match(/^\/_files\/((?:ugd|archives)\/[\w.-]+)$/)?.[1];
  const response = file ? context.redirect(`${WIX_FILES}/${file}`, 302) : await next();
  // Keep preview copies of the site out of search engines.
  if (context.url.host !== context.site?.host) response.headers.set('X-Robots-Tag', 'noindex');
  return response;
});
