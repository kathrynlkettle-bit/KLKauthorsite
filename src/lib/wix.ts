// Every read from Wix goes through this file. It uses the public, visitor-level
// headless client, so it can only see what any visitor to the site can see.
const API = 'https://www.wixapis.com';

// Public id of the Wix headless client (not a secret). Filled in once the client exists.
const CLIENT_ID: string = import.meta.env.PUBLIC_WIX_CLIENT_ID ?? '';

let cached: { token: string; expires: number } | undefined;

async function visitorToken(): Promise<string> {
  if (cached && cached.expires > Date.now()) return cached.token;
  if (!CLIENT_ID) throw new Error('PUBLIC_WIX_CLIENT_ID is not set');
  const res = await fetch(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: CLIENT_ID, grantType: 'anonymous' }),
  });
  if (!res.ok) throw new Error(`Wix token request failed: ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  cached = { token: data.access_token, expires: Date.now() + ((data.expires_in ?? 3600) - 300) * 1000 };
  return cached.token;
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: await visitorToken(), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Wix ${method} ${path} failed: ${res.status}`);
  return (await res.json()) as T;
}

export interface WixImage { url: string; width?: number; height?: number }
export interface Post {
  id: string; title: string; slug: string; excerpt?: string; firstPublishedDate: string;
  minutesToRead?: number; featured?: boolean; categoryIds?: string[]; relatedPostIds?: string[];
  media?: { displayed?: boolean; wixMedia?: { image?: WixImage } };
}

export const listPosts = async (limit = 100) =>
  (await call<{ posts?: Post[] }>('POST', '/blog/v3/posts/query', { query: { paging: { limit } } })).posts ?? [];

export const listEvents = async () =>
  (await call<{ events?: Record<string, any>[] }>('POST', '/events/v3/events/query', {
    query: { paging: { limit: 100 } }, fields: ['DETAILS', 'REGISTRATION'],
  })).events ?? [];

export const listProducts = async () =>
  (await call<{ products?: Record<string, any>[] }>('POST', '/stores/v3/products/search', {
    fields: ['CURRENCY', 'MEDIA_ITEMS_INFO', 'MIN_PRICE_VARIANT'], search: { cursorPaging: { limit: 50 } },
  })).products ?? [];

export const listPlans = async () =>
  (await call<{ plans?: Record<string, any>[] }>('POST', '/pricing-plans/v3/plans/query', {
    query: { filter: { visibility: 'PUBLIC' }, cursorPaging: { limit: 50 } },
  })).plans ?? [];

/** Items of a dashboard collection: Talks, SchoolResources or Interviews. */
export const listItems = async <T = Record<string, any>>(collection: 'Talks' | 'SchoolResources' | 'Interviews') =>
  ((await call<{ dataItems?: { data: T }[] }>('POST', '/wix-data/v2/items/query', {
    dataCollectionId: collection, query: { paging: { limit: 100 } },
  })).dataItems ?? []).map((i) => i.data);

export const getForm = async (id: string) =>
  (await call<{ form: Record<string, any> }>('GET', `/form-schema-service/v4/forms/${id}`)).form;
