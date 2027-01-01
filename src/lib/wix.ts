// Every call to Wix goes through this file. It uses the public, visitor-level
// headless client, so it can only do what any visitor to the site can do.
const API = 'https://www.wixapis.com';

/** Public id of the "KLK author site (git)" headless client in the Wix dashboard. Not a secret. */
const CLIENT_ID: string = import.meta.env.PUBLIC_WIX_CLIENT_ID || 'd67a0b44-876f-421f-b29e-d1b4d22d723c';

export type Raw = Record<string, any>;
interface Tokens { access: string; refresh: string; expires: number }

export class WixError extends Error {
  constructor(message: string, public status: number, public details?: Raw) { super(message); }
}

export async function mintTokens(refreshToken?: string): Promise<Tokens> {
  const grant = refreshToken ? { grantType: 'refresh_token', refreshToken } : { grantType: 'anonymous' };
  const res = await fetch(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: CLIENT_ID, ...grant }),
  });
  if (!res.ok) throw new WixError('Wix token request failed', res.status);
  const data = (await res.json()) as Raw;
  return { access: data.access_token, refresh: data.refresh_token, expires: Date.now() + (data.expires_in - 300) * 1000 };
}

// One shared visitor for reading public content. Never used for carts: a token is a shopper.
let shared: Tokens | undefined;
const readToken = async () => {
  if (!shared || shared.expires < Date.now()) shared = await mintTokens();
  return shared.access;
};

export async function wixFetch<T = Raw>(method: 'GET' | 'POST', path: string, body?: unknown, token?: string): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: token ?? (await readToken()), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as Raw;
    throw new WixError(err.message || `Wix ${method} ${path} failed`, res.status, err.details);
  }
  return (await res.json()) as T;
}

// Content reads are kept for a minute, so a change in the dashboard shows within about 60 seconds.
const cache = new Map<string, { until: number; value: Raw }>();
async function read(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Raw> {
  const key = path + JSON.stringify(body ?? '');
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await wixFetch(method, path, body);
  if (cache.size > 200) cache.clear();
  cache.set(key, { until: Date.now() + 60_000, value });
  return value;
}

/* ---------- Images ---------- */

/** A resized Wix image. Takes a full URL, a media id or a `wix:image://` reference. */
export function img(source: string | undefined, width: number, height?: number): string {
  if (!source) return '';
  const id = source.match(/^wix:image:\/\/v1\/([^/]+)/)?.[1]
    ?? source.match(/static\.wixstatic\.com\/media\/([^/?]+)/)?.[1]
    ?? (source.includes('/') ? undefined : source);
  if (!id) return source;
  const ext = id.split('.').pop();
  const size = height ? `fill/w_${width},h_${height},al_c` : `fit/w_${width},h_${width * 3}`;
  return `https://static.wixstatic.com/media/${id}/v1/${size},q_85/file.${ext}`;
}

/** `wix:document://v1/ugd/<id>/<name>` as a path on this site, the same one the old site used. */
export const fileHref = (source?: string) => {
  const id = source?.match(/ugd\/([^/?]+)/)?.[1];
  return id ? `/_files/ugd/${id}` : undefined;
};

/* ---------- Blog ---------- */

export interface Post {
  id: string; title: string; slug: string; excerpt?: string;
  firstPublishedDate: string; lastPublishedDate?: string; minutesToRead?: number;
  categoryIds?: string[]; metrics?: { views?: number; comments?: number };
  media?: { wixMedia?: { image?: { url: string }; videoV2?: Raw }; embedMedia?: { thumbnail?: { url: string } } };
  richContent?: { nodes?: Raw[] }; seoData?: { tags?: Raw[] };
}

const queryPosts = async (fieldsets: string[], query: Raw) =>
  ((await read('POST', '/blog/v3/posts/query', { fieldsets, query })).posts ?? []) as Post[];

export async function listPosts(): Promise<Post[]> {
  const all: Post[] = [];
  for (let offset = 0; ; offset += 100) {
    const page = await queryPosts(['METRICS'], { sort: [{ fieldName: 'firstPublishedDate', order: 'DESC' }], paging: { limit: 100, offset } });
    all.push(...page);
    if (page.length < 100) return all;
  }
}

export const getPost = async (slug: string) =>
  (await queryPosts(['METRICS', 'RICH_CONTENT', 'SEO'], { filter: { slug: { $eq: slug } }, paging: { limit: 1 } }))[0];

export const listCategories = async () =>
  ((await read('POST', '/blog/v3/categories/query', { query: {} })).categories ?? []) as { id: string; label: string; slug: string }[];

export const postImage = (post: Post) => {
  const media = post.media;
  const video = media?.wixMedia?.videoV2?.posters?.[0]?.url;
  return media?.wixMedia?.image?.url ?? video ?? media?.embedMedia?.thumbnail?.url;
};

/** Dates as the old blog wrote them, such as "Sep 10, 2026". */
export const blogDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Europe/London' });

/* ---------- Events ---------- */

/** Events still in the Wix dashboard that the site leaves out. This one never took place. */
const leftOut = ['ya-evening-at-the-cobham-bookshop'];

export async function listEvents(): Promise<Raw[]> {
  const res = await read('POST', '/events/v3/events/query', {
    query: { paging: { limit: 100 } }, fields: ['DETAILS', 'REGISTRATION', 'TEXTS'],
  });
  const start = (e: Raw) => e.dateAndTimeSettings?.startDate ?? '';
  return ((res.events ?? []) as Raw[]).filter((e) => !leftOut.includes(e.slug)).sort((a, b) => start(b).localeCompare(start(a)));
}

/** True once an event has finished. One with no date yet still counts as coming up. */
export const eventOver = (event: Raw) => {
  const s = event.dateAndTimeSettings ?? {}, end = s.endDate ?? s.startDate;
  return !s.dateAndTimeTbd && Boolean(end) && new Date(end).getTime() < Date.now();
};

export function eventDates(event: Raw) {
  const s = event.dateAndTimeSettings ?? {};
  if (s.dateAndTimeTbd || !s.startDate) return { short: 'Date to be confirmed', month: 'Date to be confirmed', long: s.dateAndTimeTbdMessage ?? 'Date to be confirmed' };
  const timeZone = s.timeZoneId ?? 'Europe/London';
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone, ...o }).format(new Date(iso));
  const time = { hour: '2-digit', minute: '2-digit' } as const;
  const day = { day: 'numeric', month: 'short', year: 'numeric' } as const;
  const end = s.hideEndDate || !s.endDate ? '' :
    ` – ${fmt(s.endDate, day) === fmt(s.startDate, day) ? '' : `${fmt(s.endDate, day)}, `}${fmt(s.endDate, time)}`;
  // Show the year unless it is this year, so past events don't look like upcoming ones.
  const year = (iso: string) => fmt(iso, { year: 'numeric' });
  const showYear = year(s.startDate) === year(new Date().toISOString()) ? {} : { year: 'numeric' as const };
  // A convention that ran for several days shows as its month once it's over.
  const severalDays = Boolean(s.endDate) && fmt(s.endDate, day) !== fmt(s.startDate, day);
  return {
    short: severalDays && eventOver(event)
      ? fmt(s.startDate, { month: 'long', year: 'numeric' })
      : fmt(s.startDate, { weekday: 'short', day: 'numeric', month: 'short', ...showYear }).replace(',', ''),
    long: `${fmt(s.startDate, day)}, ${fmt(s.startDate, time)}${end}`,
    month: fmt(s.startDate, { month: 'long', year: 'numeric' }),
  };
}

/* ---------- Shop and plans ---------- */

export const SHOP_CATEGORIES = [
  { slug: 'all-products', label: 'All Products' },
  { slug: 'editorial-services', label: 'Editorial Services' },
  { slug: 'school-talks', label: 'School Talks' },
];

/** Products still in the Wix dashboard that the site doesn't sell. Kat took the book swag pack off on 1 January 2027. */
export const notForSale = ['signed-copy'];

export const listProducts = async () =>
  (((await read('POST', '/stores/v3/products/search', {
    fields: ['CURRENCY', 'MEDIA_ITEMS_INFO', 'PLAIN_DESCRIPTION', 'INFO_SECTION', 'ALL_CATEGORIES_INFO'],
    search: { cursorPaging: { limit: 100 } },
  })).products ?? []) as Raw[]).filter((p) => !notForSale.includes(p.slug));

export async function listCategoryProducts(slug: string): Promise<Raw[]> {
  const products = await listProducts();
  const { category } = await read('GET', `/categories/v1/categories/slug/${encodeURIComponent(slug)}?treeReference.appNamespace=@wix/stores`);
  const place = (p: Raw) => (p.allCategoriesInfo?.categories ?? []).find((c: Raw) => c.id === category.id)?.index ?? -1;
  return products.filter((p) => place(p) >= 0).sort((a, b) => place(a) - place(b));
}

export const listPlans = async () =>
  (((await read('POST', '/pricing-plans/v3/plans/query', {
    query: { filter: { visibility: 'PUBLIC' }, cursorPaging: { limit: 50 } },
  })).plans ?? []) as Raw[]).filter((p) => p.status === 'ACTIVE' && !p.archived).sort((a, b) => (a.displayIndex ?? 0) - (b.displayIndex ?? 0));

/* ---------- Dashboard lists (CMS collections) ---------- */

export async function listItems(collection: string): Promise<Raw[]> {
  const items: Raw[] = [];
  for (let offset = 0; offset < 2000; offset += 100) {
    const page = ((await read('POST', '/wix-data/v2/items/query', { dataCollectionId: collection, query: { paging: { limit: 100, offset } } })).dataItems ?? []) as Raw[];
    items.push(...page.map((i) => i.data as Raw));
    if (page.length < 100) break;
  }
  return items;
}

export const listTalks = async (group: 'Schools & Festivals' | 'Writers') =>
  (await listItems('Talks')).filter((t) => t.audienceGroup === group);

export const listResources = async () =>
  (await listItems('SchoolResources')).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

/* ---------- Forms ---------- */

export const FORMS = {
  enquiry: '03cb7edc-ff1c-4894-8660-57cf504284d1',
  learning: 'c25c87bd-ccb5-4900-a840-875ee98f72ef',
  writerFeedback: '08cd847f-415c-4493-acbd-e72858d0fdce',
  eventFeedback: '14857fc6-8bfa-422f-b3ee-1b225b9c9e1c',
  bookDraw: '1c154215-40fd-43bb-a1ae-6b5b8574d99c',
  subscribe: 'c94fb346-a915-427e-96df-caf68d99db72',
  contact: '7e6122f3-247f-4924-a1f6-ccea9a8eee3e',
};

export const getForm = async (id: string) =>
  (await read('GET', `/form-schema-service/v4/forms/${id}`)).form as Raw;
