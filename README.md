# workina.cafe

San Francisco cafés on one map, with opening hours, Wi-Fi, outlets and what they're like to work from.

![workina.cafe on desktop](docs/desktop.png)

## What's here

- About 815 real cafés, checked against the city's inspection and business records. See [docs/data.md](docs/data.md).
- 55 of them with notes from published guides, each credited and linked
- Open now, good for work, Wi-Fi, outlets, quiet, open past 8 and outdoor filters, plus neighborhoods and search
- A page for every café, with its own link, title and search data
- "I've worked here" checks, reports and new cafés, saved in Cloudflare D1
- `/admin`, where new cafés, notes and reports wait for approval

Every café gets its own storefront drawing (`src/components/storefront.tsx`). The windows light up when it's open, a parasol means outdoor seats, and a laptop in the window means people recommend it for work.

## Run locally

Needs Node 22 or newer.

```bash
npm install
npm run db:local                          # creates the local database
echo "ADMIN_TOKEN=anything" > .dev.vars   # unlocks /admin
npm run dev
```

`npm run preview` runs the real Worker build instead.

## Deploy to Cloudflare

```bash
npx wrangler login
npx wrangler d1 create workinacafe        # paste the id into wrangler.jsonc
npm run db:remote
npm run deploy
npx wrangler secret put ADMIN_TOKEN       # use a long random value
```

Check that `name` in `wrangler.jsonc` matches the existing Worker before the first deploy.

## How visitor data is handled

- Answers to the fixed questions show at once. Free text and new cafés wait for approval.
- Addresses are never stored. Each visitor gets a salted hash that changes daily, used only for daily limits.

## Validate

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Stack

Next.js 16, React 19, Tailwind CSS 4, [shadcn/ui](https://ui.shadcn.com) on Base UI, [mapcn](https://mapcn.dev) with MapLibre GL, OpenFreeMap tiles recolored in `src/components/cafe-map.tsx`, OpenNext on Cloudflare Workers with D1. Type is Young Serif (SIL Open Font License, see `assets/LICENSE-YoungSerif.txt`) and Figtree.

![workina.cafe social preview](docs/social-preview.png)
