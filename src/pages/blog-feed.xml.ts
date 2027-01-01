import type { APIRoute } from 'astro';
import site from '../content/site.json';
import { listPosts } from '../lib/wix';
const esc = (s = '') => s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);

export const GET: APIRoute = async ({ site: base }) => {
  const items = (await listPosts()).slice(0, 20).map((p) => {
    const url = new URL(`/post/${p.slug}`, base).href;
    return `<item><title>${esc(p.title)}</title><link>${esc(url)}</link><guid isPermaLink="false">${p.id}</guid><pubDate>${new Date(p.firstPublishedDate).toUTCString()}</pubDate><description>${esc(p.excerpt)}</description></item>`;
  });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(site.title)}</title><link>${base}blog</link><description>${esc(site.title)}</description>${items.join('')}</channel></rss>`, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
