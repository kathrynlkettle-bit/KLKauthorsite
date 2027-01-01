// The site's words. They are edited in the Wix dashboard under CMS, in four tables:
//   Site text, Site pages, Site links, Site quotes.
// src/content/words.json holds the words as they were when the tables were made. It is only used
// for a row that is missing, or while Wix can't be reached.
import start from '../content/words.json';
import { listItems, type Raw } from './wix';

const rows = async (collection: string): Promise<Raw[]> => {
  try {
    return await listItems(collection);
  } catch (e) {
    console.error('Could not read', collection, e);
    return [];
  }
};
const inOrder = (list: Raw[]) => [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/** Only ordinary web, email, phone and on-site links, so a slip in the CMS can't run a script. */
const safeLink = (link?: string) => (link && /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(link.trim()) ? link.trim() : undefined);

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** **bold**, __underline__, [words](link) and line breaks. Everything else is shown as typed. */
const inline = (s: string) =>
  escape(s)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, label, link) => (safeLink(link) ? `<a href="${link}">${label}</a>` : all))
    .replace(/\*\*(.+?)\*\*/gs, '<strong>$1</strong>')
    .replace(/__(.+?)__/gs, '<u>$1</u>')
    .replace(/\r?\n/g, '<br />');

/** The words for one page. `w('hero.title')` is the row whose key is `<page>.hero.title`. */
export async function words(page: string) {
  const live = new Map((await rows('SiteText')).map((r) => [r.key, r]));
  const first = new Map<string, Raw>(start.text.map((r) => [r.key, r]));
  const row = (key: string) => live.get(`${page}.${key}`) ?? first.get(`${page}.${key}`) ?? {};
  const text = (key: string): string => row(key).text ?? '';
  return Object.assign((key: string) => inline(text(key)), {
    /** A blank line starts a new paragraph. */
    paras: (key: string) => text(key).split(/\r?\n\s*\n/).filter((p) => p.trim()).map(inline),
    plain: text,
    link: (key: string) => safeLink(row(key).link),
  });
}

/** One list from Site links, such as "Main menu". */
export async function links(list: string) {
  const live = await rows('SiteLinks');
  return inOrder((live.length ? live : start.links).filter((r) => r.list === list))
    .map((r) => ({ label: String(r.label ?? ''), href: safeLink(r.link) }));
}

/** Praise for a book or for events. */
export async function quotes(about: string) {
  const live = await rows('SiteQuotes');
  return inOrder((live.length ? live : start.quotes).filter((r) => r.about === about))
    .map((r) => ({ quote: String(r.quote ?? ''), who: String(r.who ?? '') }));
}

/** What only a machine would put in a message: the trap emails, and the phrases in quotes in the hidden AI notes. In lower case. */
export async function spamMarkers() {
  const found = (await rows('SitePages')).flatMap((r) => [
    r.trapEmail,
    ...[...String(r.aiNote ?? '').replaceAll('{word}', r.aiWord ?? '').matchAll(/"([^"]{5,})"/g)].map((m) => m[1]),
  ]);
  return [...new Set(found.map((m) => String(m ?? '').trim().toLowerCase()).filter((m) => m.length >= 5))];
}

/** Search title, description, hidden AI note and hidden trap email for an address. A path ending in * covers everything under it. */
export async function pageInfo(path: string) {
  const live = await rows('SitePages');
  const list: Raw[] = live.length ? live : start.pages;
  const row = list.find((r) => r.path === path)
    ?? list.find((r) => r.path?.endsWith('*') && path.startsWith(r.path.slice(0, -1)));
  if (!row) return {};
  const note = String(row.aiNote ?? '').replaceAll('{word}', row.aiWord ?? '').trim();
  const trap = /^[^\s@<>"]+@[^\s@<>"]+$/.test(String(row.trapEmail ?? '').trim()) ? String(row.trapEmail).trim() : undefined;
  return { title: row.title as string | undefined, description: row.description as string | undefined, note, trap };
}
