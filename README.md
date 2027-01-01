# K.L. Kettle author site

The front end of klkettle.com. Design, layout and page copy live here. Anything managed in the
Wix dashboard stays in Wix and is read live: blog posts, shop, events, forms, pricing plans,
members, contacts, and the Talks, SchoolResources and Interviews collections.

Status: early build. The live site is still the Wix one.

- `src/content/` site-wide words and menus
- `src/lib/wix.ts` every read from Wix
- `src/styles/theme.css` colours and fonts
- `docs/live-urls.txt` every address in the live site's sitemap; each must work here before the switch

`npm install`, copy `.env.example` to `.env`, then `npm run dev`.
