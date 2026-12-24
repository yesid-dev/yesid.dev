import type { KnipConfig } from 'knip';

const config: KnipConfig = {
	// 1Password CLI, installed outside the repository.
	ignoreBinaries: ['op'],
	workspaces: {
		'.': {
			entry: ['.github/scripts/*.test.ts'],
			project: ['.github/scripts/**/*.ts'],
		},
		'apps/web': {
			entry: ['src/env.ts', 'src/lib/state/*-boot.js', 'scripts/{check,generate,lint}-*.ts', 'tests/**/*.spec.ts'],
			project: ['src/**/*.{ts,js,svelte}', 'scripts/**/*.ts', 'tests/**/*.ts'],
			// app.css loads Tailwind through the Vite plugin.
			ignoreDependencies: ['tailwindcss'],
		},
		'apps/cms': {
			entry: ['scripts/*.{ts,mjs}', '!scripts/export-data.ts', 'extensions/*/src/index.js'],
			project: ['scripts/**/*.{ts,mjs}', 'tests/**/*.ts', 'extensions/*/src/**/*.js'],
			// The article editor extension has its own manifest and lockfile.
			ignoreDependencies: ['@directus/extensions-sdk'],
		},
		'packages/shared': {
			project: ['src/**/*.ts'],
		},
	},
};

export default config;
