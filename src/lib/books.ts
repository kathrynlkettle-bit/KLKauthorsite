// The two books, and the shops for each (Site links in the Wix CMS).
import { links, words } from './content';
import { notForSale } from './wix';

const list = [
  { id: 'cad', slug: 'control-alter-delete', title: 'Control Alter Delete', cover: '/images/control-alter-delete-cover.jpg', width: 416, height: 638, alt: 'Cover of Control Alter Delete: a kingfisher bursting out of splashes of colour' },
  { id: 'boy', slug: 'the-boy-i-am', title: 'The Boy I Am', cover: '/images/the-boy-i-am-cover.jpg', width: 1042, height: 1600, alt: 'Cover of The Boy I Am: a figure in pink seen from behind, under red and gold rays' },
];

/** Kat's own copies of a book, leaving out any taken off sale. */
export const ownCopies = async (title: string) =>
  (await links(`Buy from me: ${title}`)).filter((l) => !notForSale.some((slug) => l.href?.endsWith(`/product-page/${slug}`)));

export async function books() {
  return Promise.all(list.map(async (b) => {
    const page = await words(`book-${b.slug}`);
    return {
      ...b,
      page,
      /** True once Kat has put page 1 in the CMS. Until then nothing links to the book's page. */
      ready: Boolean(page.plain('page.1').trim()),
      shops: [...await links(`Buy ${b.title}`), ...await ownCopies(b.title)],
    };
  }));
}

/** Other websites open in a new tab. */
export const away = (href?: string) => (href?.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {});
