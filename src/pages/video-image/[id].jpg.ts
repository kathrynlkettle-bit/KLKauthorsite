// Video stills, passed on from YouTube so that a visitor's browser doesn't contact YouTube until they press play.
import type { APIRoute } from 'astro';
import { VIDEO_LISTS, videos } from '../../lib/videos';

export const GET: APIRoute = async ({ params }) => {
  const known = (await Promise.all(VIDEO_LISTS.map(videos))).flat();
  if (!known.some((v) => v.id === params.id)) return new Response(null, { status: 404 });
  for (const size of ['maxresdefault', 'sddefault', 'hqdefault']) {
    const res = await fetch(`https://i.ytimg.com/vi/${params.id}/${size}.jpg`).catch(() => undefined);
    if (res?.ok) return new Response(res.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' } });
  }
  // No still to be had: a plain black one keeps the play button and title usable.
  return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"/>', { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' } });
};
