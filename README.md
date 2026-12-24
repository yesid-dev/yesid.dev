# yesid.dev

[![cms](https://github.com/yesid-dev/yesid.dev/actions/workflows/cms.yml/badge.svg?branch=main)](https://github.com/yesid-dev/yesid.dev/actions/workflows/cms.yml)
[![secret-scan](https://github.com/yesid-dev/yesid.dev/actions/workflows/secret-scan.yml/badge.svg?branch=main)](https://github.com/yesid-dev/yesid.dev/actions/workflows/secret-scan.yml)

Source for [yesid.dev](https://yesid.dev), the portfolio and information site of
Yesid Fernando Otalora, a freelance digital-infrastructure consultant in Quebec,
Canada. It covers database engineering and SQL, data pipelines and automation,
analytics and reporting, and web development, in English, French and Spanish.

## Stack

- [SvelteKit](https://svelte.dev) with Svelte 5 and TypeScript, Tailwind CSS 4 and GSAP
- [Directus 12](https://directus.io) as the editorial CMS, on Railway with Neon Postgres and Cloudflare R2
- Vercel for the site, Bun workspaces and Turborepo for the monorepo
- The `@yesid/*` design-system packages from [yesid.design](https://github.com/yesid-dev/yesid.design)

## Quickstart

You need Bun 1.4.4 and Node.js 22.23.4+ or 24.22.1+.

```bash
git clone https://github.com/yesid-dev/yesid.dev.git
cd yesid.dev
bun install --frozen-lockfile
bun run dev
```

The site runs at http://localhost:5173. Local builds and Vercel PR previews read
content from the committed fixture, requiring no credentials or CMS access. Only
Vercel production builds export live content from Directus. Merges go through
the `main` merge queue (`gh pr merge --auto --squash`).

Check, test and build. `lint:dead` finds unused code and `lint:seams` keeps the
apps apart:

```bash
bun run check
bun run test
bun run build
bun run lint:dead
bun run lint:seams
```

End-to-end tests build and preview the site, then run Playwright against it:

```bash
cd apps/web
bunx playwright install chromium
bun run test:e2e
```

## Architecture

| Path | Owns |
|---|---|
| [`apps/web`](apps/web/README.md) | The SvelteKit site: routes, modules, SEO and the Vercel build |
| [`apps/cms`](apps/cms/README.md) | Directus schema, the content exporter, fixtures and operator tooling |
| [`packages/shared`](packages/shared/README.md) | Types, Zod schemas and shared content contracts used by both apps |

Content moves one way:

```text
Directus -> exporter -> typed modules -> SvelteKit build -> Vercel
               ^
               +-- shared fixture (local and CI builds)
```

The `@yesid/*` packages come from one exact yesid.design release, installed by
URL and pinned by integrity in `bun.lock`. Never patch them here.

## Documentation

Longer architecture docs, editorial guides, and operational runbooks (including
`deploy-now.yml`) live in Notion:

- [Architecture wiki](https://yesid-dev.notion.site/3603e8630690813bbe4ac7adac7d1bd7?v=4093e86306908049b5ee000c3e271459) (public, pinned by commit)
- Live site: [yesid.dev](https://yesid.dev)
- Design system: [yesid-dev/yesid.design](https://github.com/yesid-dev/yesid.design)
- Contributor guide: [AGENTS.md](AGENTS.md)
- Glossary: [GLOSSARY.md](GLOSSARY.md)
- Security: [SECURITY.md](SECURITY.md) | Support: [SUPPORT.md](SUPPORT.md)

## License

This repository is public for inspection, not open source. Original yesid.dev
material is all rights reserved. See [LICENSE](LICENSE),
[CONTRIBUTING.md](CONTRIBUTING.md) and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
