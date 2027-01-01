import type { APIRoute } from 'astro';
import { listCategories, listEvents, listPosts, listProducts, SHOP_CATEGORIES } from '../lib/wix';
const pages = ['', 'for-schools', 'for-schools/learning-from-you', 'for-festivals', 'feedback', 'free-cadbook-draw', 'for-writers', 'talks', 'event-support', 'blog', 'services-4', 'calendar', 'contact-8', 'pricing-plans/plans-pricing'];

export const GET: APIRoute = async ({ site }) => {
  const [posts, categories, events, products] = await Promise.all([listPosts(), listCategories(), listEvents(), listProducts()]);
  const paths = [
    ...pages,
    ...SHOP_CATEGORIES.map((c) => `category/${c.slug}`),
    ...products.map((p) => `product-page/${p.slug}`),
    ...events.map((e) => `event-details-registration/${e.slug}`),
    ...categories.map((c) => `blog/categories/${c.slug}`),
    ...posts.map((p) => `post/${p.slug}`),
  ];
  const body = paths.map((p) => `<url><loc>${new URL(p, site).href.replace(/&/g, '&amp;')}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`, { headers: { 'Content-Type': 'application/xml' } });
};
