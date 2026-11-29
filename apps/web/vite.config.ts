import adapter from '@sveltejs/adapter-vercel';
import { projectRunes } from '@yesid/config/svelte/project-runes.js';
import boot from '@yesid/ui/boot.json' with { type: 'json' };
import { createCspDirectives } from './scripts/csp-policy.mjs';
import globalData from '@csstools/postcss-global-data';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteTesting } from '@testing-library/svelte/vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import customMedia from 'postcss-custom-media';
import { visualizer } from 'rollup-plugin-visualizer';

const designTokensCss = fileURLToPath(import.meta.resolve('@yesid/tokens/tokens.css'));
const localeScriptHash = `sha256-${createHash('sha256').update(readFileSync(new URL('./src/lib/state/locale-boot.js', import.meta.url))).digest('base64')}` as const;
const weatherScriptHash = `sha256-${createHash('sha256').update(readFileSync(new URL('./src/lib/state/weather-daypart-boot.js', import.meta.url))).digest('base64')}` as const;

// SvelteKit hashes its bootstrap; the theme script hash comes from @yesid/ui/boot.json.

// `vite preview` serves local runs and e2e; Vercel serves production. Playwright's route.fetch pools its
// connections, and on Node 22 never expires an idle one itself, so the server's idle close (6 s: keepAliveTimeout
// plus its buffer) can land as a later test reuses it, failing that fetch with ECONNRESET. 0 turns the close off.
const keepPreviewConnectionsOpen: Plugin = {
	name: 'keep-preview-connections-open',
	configurePreviewServer({ httpServer }) {
		Object.assign(httpServer, { keepAliveTimeout: 0 });
	},
};

// svelteTesting() is a Vite plugin from @testing-library/svelte that:
//   - adds 'browser' to resolve.conditions (makes Svelte use index-client.js)
//   - adds @testing-library/svelte* to ssr.noExternal (forces Vite transform)
// It only activates when process.env.VITEST is set, so it's safe to include always.
export default defineConfig({
	css: {
		postcss: {
			plugins: [
				globalData({ files: [designTokensCss] }),
				customMedia({ preserve: false }),
			],
		},
	},
	resolve: {
		// The installed UI package and app-owned wrappers must share
		// one bits-ui context registry when they compose Root and Content.
		dedupe: ['bits-ui'],
	},
	plugins: [
		keepPreviewConnectionsOpen,
		tailwindcss(),
		sveltekit({
			extensions: ['.svelte'],
			compilerOptions: {
				// defaults to rune mode for the project, except for `node_modules`. Can be removed in svelte 6.
				runes: projectRunes(import.meta.dirname)
			},

			// Pin to Node 22 LTS. The adapter auto-detects the runtime but Bun ships
			// a newer Node.js ABI that the adapter rejects — explicit runtime avoids this.
			adapter: adapter({ runtime: 'nodejs22.x' }),

			csp: {
				mode: 'hash',
				directives: createCspDirectives({ themeScriptHash: boot.hash as `sha256-${string}`, localeScriptHash, weatherScriptHash, vercelEnv: process.env.VERCEL_ENV })
			},
			prerender: {
				// '*' keeps the default crawl; the llms files are linked from nowhere,
				// so the crawler needs them as explicit entries.
				entries: ['*', '/llms.txt', '/llms-full.txt']
			}
		}),
		svelteTesting(),
		// Bundle size visualizer — emits dist/stats.html on production build.
		// Opened via `bun run bundle-size` (see package.json).
		// Dev + test unaffected (plugin runs only on build).
		visualizer({
			filename: 'dist/stats.html',
			gzipSize: true,
			brotliSize: true,
			template: 'treemap',
			open: false,
		}),
	],
	ssr: {
		// bits-ui ships .svelte files in dist/ — Vite SSR must process them
		// through the Svelte compiler instead of treating as native ESM.
		// gsap (+ plugins like Flip) ship CJS that breaks Node ESM SSR with
		// "Named export not found" / "Cannot use import statement outside a
		// module" — force Vite to bundle them so interop is resolved at build
		// time. Verified fix for /blog + /projects 500 on yesid-dev.vercel.app.
		//
		// slice-23: embla-carousel-wheel-gestures was left as a bare
		// side-effect `import "embla-carousel-wheel-gestures"` in the SSR
		// bundle (Rollup can't prove it's side-effect-free). The package's
		// "exports.import" points to a .js file with ESM `import` syntax but
		// no `"type":"module"` in its package.json, so Vercel's Node runtime
		// parses it as CJS and throws "Cannot use import statement outside a
		// module" on `/`. Inline it (+ siblings) at SSR build time to avoid
		// the runtime resolution mismatch.
		noExternal: [
			// sanitize-html is CJS but htmlparser2 12 is ESM-only. Resolve that
			// interop at build time, including the parser's DOM/entity modules.
			'sanitize-html',
			'htmlparser2',
			'domhandler',
			'domutils',
			'domelementtype',
			'dom-serializer',
			'entities',
			'@yesid/tokens',
			'@yesid/seo-kit',
			'bits-ui',
			'gsap',
			'embla-carousel',
			'embla-carousel-svelte',
			'embla-carousel-wheel-gestures',
			'embla-carousel-reactive-utils',
			'wheel-gestures',
		],
	},
	test: {
		// Vitest 5's disk cache does not restore Svelte's virtual CSS metadata.
		// Compile components in-process so their styles remain available to Vite.
		fsModuleCache: false,
		// Two projects: "data" for pure logic tests (node, fast),
		// "dom" for component/motion tests (happy-dom, full mocks).
		// Split introduced in the 2026-04-08 testing-optimization pass
		// (slice-17f); design notes live in Notion.
		projects: [
			{
				extends: true,
				test: {
					name: 'data',
					include: [
						'src/lib/adapters/**/*.test.ts',
						'src/lib/catalog/**/*.test.ts',
						'src/lib/content/**/*.test.ts',
						'src/lib/live/**/*.test.ts',
						'src/lib/navigation/**/*.test.ts',
						'src/lib/directus/**/*.test.ts',
						'src/lib/schemas/**/*.test.ts',
						'src/lib/server/**/*.test.ts',
						'src/lib/utils/**/*.test.ts',
						'src/lib/state/**/*.test.ts',
						'src/lib/styles/**/*.test.ts',
						'src/lib/og/**/*.test.ts',
						'src/lib/projects/**/*.test.ts',
						'src/params/**/*.test.ts',
						'src/tests/**/*.test.ts',
					],
					// slice-17f L3+L4: utils/ tests use @testing-library/svelte render()
					// which requires a DOM. Route them to the `dom` project instead.
					exclude: ['src/tests/utils/**/*.test.ts', 'src/lib/state/**/*.svelte.test.ts'],
					environment: 'node',
					globals: true,
					pool: 'threads',
					setupFiles: ['./src/tests/setup.data.ts'],
				},
			},
			{
				extends: true,
				test: {
					name: 'dom',
					include: [
						'src/lib/components/**/*.test.ts',
						'src/lib/analytics/**/*.test.ts',
						'src/lib/stores/**/*.test.ts',
						'src/lib/state/**/*.svelte.test.ts',
						'src/lib/motion/**/*.test.ts',
						'src/routes/**/*.test.ts',
						// slice-17f L3+L4: tests/utils/ houses render fixtures + DOM
						// assertion helpers. happy-dom env required.
						'src/tests/utils/**/*.test.ts',
					],
					environment: 'happy-dom',
					globals: true,
					pool: 'threads',
					setupFiles: ['./src/tests/setup.dom.ts'],
				},
			},
		],
	},
});
