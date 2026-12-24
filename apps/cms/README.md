# yesid.dev CMS

Directus 12 editorial source for [yesid.dev](https://yesid.dev). This package
owns the Directus schema snapshot, build-time content exporter, media variant
pipeline, and guarded operator tooling. Production runs on Railway at
`https://cms.yesid.dev` with Neon Postgres and Cloudflare R2. There is no hosted
dev CMS; Vercel PR previews build from the shared fixture.

## Ownership

| Path | Owns |
|---|---|
| [`Dockerfile`](Dockerfile) | Digest-pinned `directus/directus:12.5.1` with `directus-extension-sync@3.0.6`, `article-editor`, and `noindex` extensions |
| [`directus/`](directus/) | Reviewable `directus-sync` collections and schema snapshot (single schema authority) |
| [`fixtures/`](fixtures/) | Inventory of the images committed under `apps/web/static`, and the receipt of their encoded copies |
| [`scripts/lib/fetchers/`](scripts/lib/fetchers/) | Read-side adapters from Directus rows to `@repo/shared` contracts |
| [`scripts/lib/export-modules.ts`](scripts/lib/export-modules.ts) | Export module registry, validation, and emission configs |
| [`scripts/`](scripts/) | Export, audit, mirror, variant refresh, and guarded sync entry points |
| [`tests/`](tests/) | Offline schema, fixture, permission, and workflow contract tests |

## Commands

From the repository root:

```bash
bun run --cwd apps/cms check
bun run --cwd apps/cms test
bun run --cwd apps/cms export:fallbacks
bun run --cwd apps/cms sync:diff
bun run --cwd apps/cms sync:pull
bun run --cwd apps/cms sync:push
```

Refresh the committed fixture from a live cache:

```bash
bun apps/cms/scripts/trim-export-fixture.ts
```

Refresh responsive WebP variants and receipts after updating a committed mirror:

```bash
bun apps/cms/scripts/refresh-media-variants.ts
```

Run a disposable local Directus container (never point at production Postgres):

```bash
cp apps/cms/.env.example apps/cms/.env
docker build -t yesid-cms-local apps/cms
docker run --rm -p 8055:8055 --env-file apps/cms/.env yesid-cms-local
```

## Environment contract

| Target | CMS origin | Build credential | Export rule |
|---|---|---|---|
| Vercel Production | `https://cms.yesid.dev` | `DIRECTUS_BUILD_TOKEN` | Live or fail (`VERCEL_ENV=production`) |
| Vercel Preview (staging) | none | none | Shared fixture (`packages/shared/fixtures/export-data.json`) |
| Local | none by default | none by default | Fixture; `EXPORT_FALLBACKS_SOURCE=live` enables live/cache |

## Operational guards

- Never invoke raw `directus-sync push`; always use `bun run sync:push`, which
  guards production targets, excludes `permissions` by default, refuses broad
  policy/permission pushes to production, and preserves per-environment settings
  file references.
- **Publish site** is a manual Directus flow triggering one Vercel production
  build; saving content never triggers a rebuild.
- Editorial manuals (image layouts, table row headers, publishing images,
  extension rollout, recovery, and project share-copy rules) live in the Notion
  Architecture wiki.
