# yesid.dev web application

Public SvelteKit application: routes, domain modules, prerendering, SEO,
cookieless analytics, contact delivery, and the Vercel build. It consumes
build-time editorial exports and `@repo/shared`; it never queries Directus for
page content at request time.

## Runtime seams

| Path | Contract |
|---|---|
| [`src/lib/catalog/`](src/lib/catalog/) | Synchronous generated-content catalog and shared availability rules. |
| [`src/lib/seo/`](src/lib/seo/) | Synchronous page SEO and JSON-LD composition. |
| [`src/lib/content/`](src/lib/content/) | 23 ignored build-time modules emitted by `apps/cms`; never edit by hand. |
| [`src/lib/media/`](src/lib/media/) | Media resolution seam: committed mirrors + live-build `/images/cms/` files. Dev-only Directus fallback; production fails closed on unknown UUIDs. |
| [`../../packages/shared/`](../../packages/shared/) | Shared product types, Zod schemas, and text utilities. |

## Asset serving map

| Location | What | Serving model |
|---|---|---|
| `apps/cms/brand/yesid-{wordmark,icon}.svg` | Canonical brand SVGs | Directus admin chrome |
| `static/favicon.{svg,ico}`, `static/apple-touch-icon.png` | Site favicons (16/32/48px ICO + 180px touch icon) | Static root files |
| `src/lib/assets/blog-icons/*.svg` | 21 blog topic icons | Vite `?raw` glob |
| `src/lib/assets/project-fallbacks/*.svg` | Digital-infrastructure fallback blueprints | Vite `?raw` imports |
| `src/lib/components/blueprints/` | Decorative blueprint drawings and `BlueprintShell` | Inline Svelte modules |
| `static/svg/services/*.svg` | 6 service line icons | Vite `?raw` glob (SSR) |
| `static/images/**` | Committed raster/SVG mirrors; `images/cms/` is build-generated and ignored | Static via `media-assets.ts` |
| `static/og/**.png` | 27 committed route/service OG cards minted by `scripts/generate-og-cards.ts`; blog/project cards prerender at build | Static `/og/*` |

## Commands

Run from the repository root:

```bash
bun run --cwd apps/web check
bun run --cwd apps/web test
bun run --cwd apps/web build
bun run --cwd apps/web check:build
bun run --cwd apps/web lint:design
```

Default runs use the shared fixture without credentials or network. Only Vercel
production exports live content; local live export uses `EXPORT_FALLBACKS_SOURCE=live`.
Longer architecture, privacy, and share-copy specs live in the Notion Architecture wiki.
