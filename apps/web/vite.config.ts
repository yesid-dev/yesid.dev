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

// `vite preview` serves local runs and e2e; Playwright pools connections without expiring
// idle sockets, so disabling keepAliveTimeout avoids ECONNRESET on reused connections.
const keepPreviewConnectionsOpen: Plugin = {
	name: 'keep-preview-connections-open',
	configurePreviewServer({ httpServer }) {
		Object.assign(httpServer, { keepAliveTimeout: 0 });
	},
};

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
		// Installed UI package and app wrappers must share one bits-ui context registry.
		dedupe: ['bits-ui'],
	},
	plugins: [
		keepPreviewConnectionsOpen,
		tailwindcss(),
		sveltekit({
			extensions: ['.svelte'],
			compilerOptions: {
				runes: projectRunes(import.meta.dirname),
			},
			// Pin to Node 22 LTS for adapter compatibility under Bun builds.
			adapter: adapter({ runtime: 'nodejs22.x' }),
			csp: {
				mode: 'hash',
				directives: createCspDirectives({
					themeScriptHash: boot.hash as `sha256-${string}`,
					localeScriptHash,
					weatherScriptHash,
					vercelEnv: process.env.VERCEL_ENV,
				}),
			},
			prerender: {
				entries: ['*', '/sitemap.xml', '/llms.txt', '/llms-full.txt'],
			},
		}),
		svelteTesting(),
		...(process.env.ANALYZE === '1'
			? [
					visualizer({
						filename: 'dist/stats.html',
						gzipSize: true,
						brotliSize: true,
						template: 'treemap',
						open: false,
					}),
				]
			: []),
	],
	ssr: {
		// Inline packages with Svelte source, CJS/ESM interop, or ESM files missing type:module.
		noExternal: [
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
			'embla-carousel-wheel-gestures',
			'embla-carousel-reactive-utils',
			'wheel-gestures',
		],
	},
	test: {
		// Compile Svelte components in-process so virtual CSS metadata stays intact.
		fsModuleCache: false,
		projects: [
			{
				extends: true,
				test: {
					name: 'data',
					include: [
						'src/lib/seo/**/*.test.ts',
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
						'src/lib/state/**/*.svelte.test.ts',
						'src/lib/motion/**/*.test.ts',
						'src/routes/**/*.test.ts',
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
