# Shared product contracts

`@repo/shared` owns the product-domain interfaces that both the SvelteKit app
and Directus tooling must agree on. It contains types, Zod schemas, asset
contracts, small domain utilities, and dependency-free runtime constants. It
does not own editorial data, generated content modules, UI behavior, or CMS
operations.

## Public interfaces

| Import | Use |
|---|---|
| `@repo/shared` | Compatibility aggregate for existing consumers. Prefer a narrower subpath in new code. |
| `@repo/shared/types` | Type-only product content interfaces with zero runtime imports. |
| `@repo/shared/schemas` | Zod validation schemas for CMS inputs and generated content. Carries a runtime Zod dependency. |
| `@repo/shared/schemas/jsonld` | Zod validation schemas and types for JSON-LD structured data nodes. |
| `@repo/shared/utils/text` | Browser-safe, dependency-free text helpers (`kebabSlug`, `stripHtml`, `wordCount`, `readingTime`, `extractHeadings`). |

The dependency direction is always applications to shared contracts:

```text
apps/cms  ─┐
           ├─> @repo/shared
apps/web  ─┘
```

This package must not import either application. App-specific composition stays
with its app, and cross-app behavior belongs here only when both consumers need
one product-owned contract.

## Content and locale contracts

Directus remains the editorial source. The CMS emitter registry validates and
writes the 23 generated modules consumed by `apps/web` at build time. Trusted
Vercel builds export live from Directus; other builds default to this package's
committed fixture, `packages/shared/fixtures/export-data.json`, refreshed with
`apps/cms/scripts/trim-export-fixture.ts` from a live export snapshot. Generated
modules are never committed. This package defines their shapes and hosts the
fixture but neither reads Directus nor emits runtime content.

The locale union is exactly `en`, `fr`, and `es`. English is required in shared
localized values; French and Spanish may fall back to English at the field
shape. That schema rule is distinct from public route publication and from the
content-coverage tests that prove which translations exist.

## Failure behavior

- Schemas reject malformed CMS and generated-content shapes at the validation
  boundary.
- Asset contracts reject unknown semantic identities instead of silently
  inventing paths.
- Runtime-only constants must remain importable without pulling the schema
  barrel into a client bundle.

Run the package suite from the repository root:

```bash
bun run --cwd packages/shared test
```

Content export, recovery, and environment rules belong to the
[CMS owner guide](../../apps/cms/README.md). Web rendering, media fallback and
privacy rules belong to the [web owner guide](../../apps/web/README.md).
