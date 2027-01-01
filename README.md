# K.L. Kettle author site

The front end of klkettle.com. Design, layout and page copy live here. Anything managed in the
Wix dashboard stays in Wix and is read live, so changes there show here within about a minute.

Status: built, not live. klkettle.com is still the Wix editor site.

## Changing things

| To change | Go to |
| --- | --- |
| Words and buttons on a page | Wix dashboard, CMS, **Site text** |
| Search titles, descriptions, hidden AI notes | Wix dashboard, CMS, **Site pages** |
| Menus, social icons, shop links | Wix dashboard, CMS, **Site links** |
| Videos on Talks and For Writers | Wix dashboard, CMS, **Site links**, lists `Videos: Talks` and `Videos: For Writers` (YouTube links only) |
| Praise for books and events | Wix dashboard, CMS, **Site quotes** |
| Colours, fonts, buttons, header | `src/styles/theme.css` |
| Header and footer structure | `src/layouts/Base.astro` |
| Images and downloads | `public/images/`, `public/_files/` |
| Blog posts, products, events, plans, form questions | Wix dashboard |
| Talks and school resources | Wix dashboard, CMS, the Talks and SchoolResources collections |

### Writing in the CMS

- `**bold**`, `__underline__`, `[words](link)`. A blank line starts a new paragraph.
- To remove something, empty its Text. Deleting the row brings back the original words from
  `src/content/words.json`, which is also what shows if Wix can't be reached.
- Don't change the Key column: it is how a page finds its words.
- Links must start with `https://`, `/`, `#`, `mailto:` or `tel:`.

### Hidden AI notes

A Site pages row can hold a note that people and screen readers never meet, but AI agents reading
the page do. `{word}` in the note becomes that row's code word. Mail that quotes a code word was
written by an AI agent, and the word says which page it read. Keep the words out of this repo.

The row's "Hidden trap email" is hidden the same way. Nobody is ever given that address, so mail sent
to it most likely came from a scraper that collects addresses. Keep it out of this repo too.

## How it talks to Wix

- `src/lib/content.ts` turns the CMS tables into the words on each page.
- `src/lib/wix.ts` holds every read. The client id in it is public, not a secret.
- `src/lib/cart.ts` holds the basket. Paying happens on a Wix page, so the Wix site must stay published.
- `src/lib/forms.ts` sends forms to Wix Forms, where submissions and email alerts are managed.

## Running it

`npm install`, then `npm run dev`. `npm run check` and `npm run build` must both pass.

It runs on Cloudflare Workers. In Cloudflare's Workers Builds, use `npm run build` as the build
command and keep the default deploy command, `npx wrangler deploy`. The build leaves the finished
site in `.deploy`. Any address other than www.klkettle.com asks search engines not to list it.

## How it shares the address with Wix

This site answers first at www.klkettle.com. Anything it has no page for goes to the Wix site
(`src/middleware.ts`): the checkout, downloads stored by Wix and `/dev`, which keeps its password.
So the Wix site must stay published on www.klkettle.com, with its Cloudflare DNS record unchanged.

The switch is a Cloudflare Workers **route**, `www.klkettle.com/*`, not a custom domain: a custom
domain would cut Wix off. Removing the route puts the old site back. Every address in
`docs/live-urls.txt` must work here.
