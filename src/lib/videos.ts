// Videos of Kat on other people's channels. They are in the Wix dashboard: CMS, Site links, in the lists below.
import { links } from './content';

export const VIDEO_LISTS = ['Videos: Talks', 'Videos: For Writers'] as const;

/** The id in any kind of YouTube link. */
export const youtubeId = (link?: string) =>
  link?.match(/^https?:\/\/(?:www\.|m\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/|shorts\/))([\w-]{11})/)?.[1];

/** Links that aren't YouTube videos are left out. */
export const videos = async (list: (typeof VIDEO_LISTS)[number]) =>
  (await links(list)).flatMap((v) => {
    const id = youtubeId(v.href);
    return id ? [{ id, title: v.label, href: v.href }] : [];
  });
