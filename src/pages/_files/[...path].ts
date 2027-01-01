// Downloads keep the addresses they had on the old site. The ones the pages use are in
// public/_files; anything else (such as school resources) is still in the Wix dashboard.
import type { APIRoute } from 'astro';
import { WIX_FILES } from '../../lib/wix';

export const GET: APIRoute = ({ params, redirect }) =>
  /^(ugd|archives)\/[\w.-]+$/.test(params.path ?? '') ? redirect(`${WIX_FILES}/${params.path}`, 302) : new Response('Not found', { status: 404 });
