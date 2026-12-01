import { defineConfig } from '@playwright/test';
import { yesidProjects } from '@yesid/config/playwright';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Specs import ignored content modules during collection, before globalSetup or
// webServer runs. Emit them here so fresh local runs and --list work too,
// unless running against a prebuilt CI artifact whose content modules already exist.
const generatedContentIndex = fileURLToPath(new URL('./src/lib/content/index.ts', import.meta.url));
if (process.env.TEST_WORKER_INDEX === undefined && !(process.env.E2E_PREBUILT === '1' && existsSync(generatedContentIndex))) {
	execFileSync('bun', ['run', '--cwd', fileURLToPath(new URL('../cms', import.meta.url)), 'export:fallbacks'], {
		env: { ...process.env, EXPORT_FALLBACKS_SOURCE: 'fixture' },
		stdio: 'inherit'
	});
}

// PLAYWRIGHT_BASE_URL runs the suite against a deployed preview instead of the local build.
const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL;
const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = externalBaseURL ?? `http://localhost:${port}`;

// --shard splits tests by count in project order. Desktop and theme tests take several times longer than phone and
// tablet tests, so this order evens out the CI shards' run time. Unlisted projects run last.
const shardOrder = ['phone', 'reduced-motion', 'desktop', 'tablet', 'light', 'dark'];
const rank = ({ name = '' }: { name?: string }) => shardOrder.indexOf(name) + 1 || shardOrder.length + 1;

export default defineConfig({
	// CI splits tests across shards with two workers; local previews keep file-level parallelism.
	fullyParallel: Boolean(externalBaseURL) || Boolean(process.env.CI),
	workers: externalBaseURL ? Number(process.env.PLAYWRIGHT_WORKERS ?? 8) : process.env.CI ? 2 : undefined,
	retries: 0,
	timeout: process.env.CI ? 45_000 : 30_000,
	expect: { timeout: process.env.CI ? 10_000 : 5_000 },
	use: {
		baseURL,
		// A failed test keeps its trace; CI uploads it inside the shard's blob report.
		trace: 'retain-on-failure',
		// Content-interaction specs use a returning expanded visitor; fresh-storage specs override this.
		storageState: { cookies: [], origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: 'sections-choice', value: 'expanded' }] }] },
		// Vercel previews sit behind Deployment Protection; the bypass header gets the suite past it.
		...(externalBaseURL && process.env.VERCEL_AUTOMATION_BYPASS_SECRET
			? {
					extraHTTPHeaders: {
						'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
						'x-vercel-set-bypass-cookie': 'true'
					}
				}
			: {})
	},
	...(externalBaseURL
		? {}
		: {
				webServer: {
					// CI builds once through turbo, so E2E_PREBUILT only previews.
					command: process.env.E2E_PREBUILT ? `bun run preview --port ${port} --strictPort` : `bun run build && bun run preview --port ${port} --strictPort`,
					port,
					reuseExistingServer: !process.env.CI,
					timeout: 180_000,
					env: { EXPORT_FALLBACKS_SOURCE: 'fixture', PUBLIC_PLAUSIBLE_DOMAIN: 'yesid.dev' }
				}
			}),
	testDir: 'tests',
	testMatch: '**/*.spec.ts',
	projects: yesidProjects(baseURL).sort((a, b) => rank(a) - rank(b))
});
