import { legalTruth, demoFeedDisclosures } from './lib/validators/live-export';
import { describe, expect, it } from 'bun:test';
import type { BlockEditorDoc } from '@repo/shared';
import { mkdirSync, readdirSync, rmSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import { readCache, writeCache } from './lib/cache';
import { FIXTURE_PATH } from './trim-export-fixture';
import { fallbackBanner, raceWithStallGuard } from './lib/export-run';
import { decideExit, resolveContentSource, resolveFallbackPolicy, run } from './export-fallbacks';

describe('offline export fixture', () => {
	const fixtureCli = async (args: string[], env: Record<string, string | undefined> = {}) => {
		const child = Bun.spawn({
			cmd: [process.execPath, '--no-env-file', joinPath(import.meta.dir, 'export-fallbacks.ts'), ...args],
			cwd: joinPath(import.meta.dir, '..'),
			env: { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '',
				EXPORT_FALLBACKS_SOURCE: 'fixture', PUBLIC_DIRECTUS_URL: 'http://127.0.0.1:1', ...env },
			stdout: 'pipe', stderr: 'pipe',
		});
		const [exitCode, stdout, stderr] = await Promise.all([
			child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
		]);
		return { exitCode, output: stdout + stderr };
	};

	it('emits all modules without credentials or a reachable CMS', async () => {
		const emitDir = joinPath(import.meta.dir, '..', `.fixture-export-test-${crypto.randomUUID()}`);
		try {
			const result = await fixtureCli(['--emit-dir', emitDir], {
				VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feature/offline', EXPORT_FALLBACKS_SOURCE: 'live',
			});
			expect(result.exitCode).toBe(0);
			expect(result.output).toContain('Ignoring EXPORT_FALLBACKS_SOURCE=live on untrusted Vercel target');
			expect(result.output).not.toMatch(/auth failed|fetch:|cache fallback/);
			expect(readdirSync(emitDir).filter(file => file.endsWith('.ts'))).toHaveLength(23);
			expect(readdirSync(emitDir).filter(file => file.endsWith('.json'))).toEqual(['.export-fingerprint.json']);
			expect(await Bun.file(joinPath(emitDir, '.cms-cache.json')).exists()).toBe(false);
		} finally { rmSync(emitDir, { recursive: true, force: true }); }
	}, 30_000);

	it('skips warm fixture re-export via fingerprint and re-emits only missing files when invalidated', async () => {
		const emitDir = joinPath(import.meta.dir, '..', `.fixture-warm-test-${crypto.randomUUID()}`);
		const staticRoot = joinPath(import.meta.dir, '..', `.fixture-static-test-${crypto.randomUUID()}`);
		try {
			const cold = await run({
				source: 'fixture',
				directusUrl: 'fixture',
				token: '',
				dryRun: false,
				emitDir,
				mediaOptions: { staticRoot, cacheRoot: joinPath(staticRoot, 'cache') },
			});
			expect(cold).toEqual({ source: 'fixture', emitted: 23 });

			const siteMetaPath = joinPath(emitDir, 'site-meta.ts');
			const pinned = new Date('2020-01-01T00:00:00Z');
			utimesSync(siteMetaPath, pinned, pinned);
			const pinnedMtime = statSync(siteMetaPath).mtimeMs;

			const warm = await run({
				source: 'fixture',
				directusUrl: 'fixture',
				token: '',
				dryRun: false,
				emitDir,
				mediaOptions: { staticRoot, cacheRoot: joinPath(staticRoot, 'cache') },
			});
			expect(warm).toEqual({ source: 'current', emitted: 0 });
			expect(statSync(siteMetaPath).mtimeMs).toBe(pinnedMtime);

			// Deleting one emitted module invalidates the skip, while unchanged modules keep their mtimes.
			unlinkSync(joinPath(emitDir, 'nav.ts'));
			const repaired = await run({
				source: 'fixture',
				directusUrl: 'fixture',
				token: '',
				dryRun: false,
				emitDir,
				mediaOptions: { staticRoot, cacheRoot: joinPath(staticRoot, 'cache') },
			});
			expect(repaired).toEqual({ source: 'fixture', emitted: 23 });
			expect(await Bun.file(joinPath(emitDir, 'nav.ts')).exists()).toBe(true);
			expect(statSync(siteMetaPath).mtimeMs).toBe(pinnedMtime);

			// Any other content, image, exporter or schema input exports again.
			const stampPath = joinPath(emitDir, '.export-fingerprint.json');
			const stamp = await Bun.file(stampPath).json();
			writeFileSync(stampPath, JSON.stringify({ ...stamp, inputs: 'other inputs' }));
			expect(await run({ source: 'fixture', emitDir, mediaOptions: { staticRoot, cacheRoot: joinPath(staticRoot, 'cache') } }))
				.toEqual({ source: 'fixture', emitted: 23 });
			expect(await Bun.file(stampPath).json()).toEqual(stamp);

			// An export that fails halfway does not leave modules that look current.
			await expect(
				run({ source: 'live', emitDir, directusUrl: 'https://cms.yesid.dev', token: '', contentSource: { kind: 'live', read: async () => ({ unknown: 1 }) } }),
			).rejects.toThrow('unknown');
			expect(await Bun.file(stampPath).exists()).toBe(false);
		} finally {
			rmSync(emitDir, { recursive: true, force: true });
			rmSync(staticRoot, { recursive: true, force: true });
		}
	}, 30_000);

	it('refuses production before LIVE, argument parsing or authentication', async () => {
		for (const overrides of [{}, { EXPORT_FALLBACKS_LIVE: '1' }]) {
			const result = await fixtureCli(['--unknown'], { VERCEL_ENV: 'production', ...overrides });
			expect(result.exitCode).toBe(1);
			expect(result.output).toContain('Trusted CMS builds refuse EXPORT_FALLBACKS_SOURCE=fixture');
			expect(result.output).not.toMatch(/auth failed|fetch:|Unknown option/);
		}
	});
});

describe('failed live export retains last-good generated output', () => {
	it('does not replace an existing content module after a real HTTP fetch failure', async () => {
		const emitDir = joinPath(import.meta.dir, '..', `.export-failure-test-${crypto.randomUUID()}`);
		mkdirSync(emitDir, { recursive: true });
		const marker = joinPath(emitDir, 'site-meta.ts');
		writeFileSync(marker, 'last approved generated content');
		const server = Bun.serve({ port: 0, fetch: () => new Response('fixture CMS unavailable', { status: 403 }) });
		try {
			expect(await run({ source: 'live', directusUrl: server.url.origin, token: 'fixture', emitDir, dryRun: false, policy: 'fail' })).toEqual({ source: 'none', emitted: 0 });
			expect(await Bun.file(marker).text()).toBe('last approved generated content');
			expect(readdirSync(emitDir)).toEqual(['site-meta.ts']);
		} finally { server.stop(true); rmSync(emitDir, { recursive: true, force: true }); }
	});

	it('fails without live content or cache, and emits all modules from an available cache', async () => {
		const emitDir = joinPath(import.meta.dir, '..', `.cache-export-test-${crypto.randomUUID()}`);
		const server = Bun.serve({ port: 0, fetch: () => new Response('unavailable', { status: 403 }) });
		const opts = { source: 'live' as const, directusUrl: server.url.origin, token: 'fixture', emitDir, dryRun: false, policy: 'soft' as const };
		try {
			const missing = await run(opts);
			expect(missing).toEqual({ source: 'none', emitted: 0 });
			expect(decideExit(missing, 'soft')).toBe(1);
			const cached = { ...(await readCache(FIXTURE_PATH))!, mediaAssets: {}, mediaVariants: {} };
			cached.siteLabels!.heroDashboard.vehiclesSub = { ...demoFeedDisclosures };
			const legalDoc = (slug: string, locale: 'en' | 'fr' | 'es'): BlockEditorDoc => ({ time: 1, version: '2.31.2', blocks: [
				'contact@yesid.dev',
				slug === 'privacy' ? legalTruth.privacyProfile[locale] : legalTruth.cookieProfile[locale],
			].map((text, index) => ({ id: String(index), type: 'paragraph', data: { text } })) });
			cached.legalPages = cached.legalPages!.map(page => ({ ...page, body: {
				en: legalDoc(page.slug, 'en'), fr: legalDoc(page.slug, 'fr'), es: legalDoc(page.slug, 'es'),
			} }));
			const cache = joinPath(emitDir, '.cms-cache.json');
			await writeCache(cache, cached, 'synthetic');
			const before = await Bun.file(cache).text();
			expect(await run(opts)).toEqual({ source: 'cache', emitted: 23 });
			expect(readdirSync(emitDir).filter(file => file.endsWith('.ts'))).toHaveLength(23);
			expect(await Bun.file(cache).text()).toBe(before);
		} finally { server.stop(true); rmSync(emitDir, { recursive: true, force: true }); }
	});
});

describe('content source and fallback policy matrix', () => {
	it.each([
		['local default', {}, 'fixture', 'soft'],
		['CI default', { CI: 'true' }, 'fixture', 'soft'],
		['local fixture', { EXPORT_FALLBACKS_SOURCE: 'fixture' }, 'fixture', 'soft'],
		['local explicit live', { EXPORT_FALLBACKS_SOURCE: 'live' }, 'live', 'soft'],
		['local LIVE flag alone', { EXPORT_FALLBACKS_LIVE: '1' }, 'fixture', 'soft'],
		['untrusted preview', { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feature/test' }, 'fixture', 'soft'],
		['untrusted preview with LIVE flag', { VERCEL_ENV: 'preview', EXPORT_FALLBACKS_LIVE: '1' }, 'fixture', 'soft'],
		['untrusted preview explicit live', { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feature/test', EXPORT_FALLBACKS_SOURCE: 'live' }, 'fixture', 'soft'],
		['preview without branch explicit live', { VERCEL_ENV: 'preview', EXPORT_FALLBACKS_SOURCE: 'live' }, 'fixture', 'soft'],
		['Vercel development explicit live', { VERCEL_ENV: 'development', EXPORT_FALLBACKS_SOURCE: 'live' }, 'fixture', 'soft'],
		['Vercel development', { VERCEL_ENV: 'development' }, 'fixture', 'soft'],
		['production', { VERCEL_ENV: 'production' }, 'live', 'fail'],
		['production with LIVE flag', { VERCEL_ENV: 'production', EXPORT_FALLBACKS_LIVE: '1' }, 'live', 'fail'],
		['production explicit live', { VERCEL_ENV: 'production', EXPORT_FALLBACKS_SOURCE: 'live' }, 'live', 'fail'],
		['develop preview', { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'develop' }, 'fixture', 'soft'],
	] as const)('%s', (_label, env, source, policy) => {
		expect(resolveContentSource(env)).toBe(source);
		expect(resolveFallbackPolicy(env)).toBe(policy);
	});
	it('refuses fixture on production', () => {
		expect(() => resolveContentSource({ VERCEL_ENV: 'production', EXPORT_FALLBACKS_SOURCE: 'fixture' })).toThrow('refuse');
	});
	it('fails when no content source exists and forbids cache on trusted targets', () => {
		for (const policy of ['soft', 'fail'] as const) {
			expect(decideExit({ source: 'none', emitted: 0 }, policy)).toBe(1);
			expect(decideExit({ source: 'live', emitted: 20 }, policy)).toBe(0);
		}
		expect(decideExit({ source: 'cache', emitted: 20 }, 'soft')).toBe(0);
		expect(decideExit({ source: 'fixture', emitted: 20 }, 'soft')).toBe(0);
		expect(decideExit({ source: 'cache', emitted: 20 }, 'fail')).toBe(1);
		expect(decideExit({ source: 'fixture', emitted: 20 }, 'fail')).toBe(1);
	});
});

it('says loudly that a build uses the last export and why', () => {
	const banner = fallbackBanner('ECONNREFUSED');
	expect(banner).toContain('CONTENT FALLBACK IN USE');
	expect(banner).toContain('source: .cms-cache.json');
	expect(banner).toContain('fetch error: ECONNREFUSED');
});

describe('complete export boundary', () => {
	const runCli = async (env: Record<string, string> = {}) => {
		const child = Bun.spawn({
			cmd: [
				process.execPath,
				'--no-env-file',
				joinPath(import.meta.dir, 'export-fallbacks.ts'),
				'--dry-run',
				'--module=services',
			],
			cwd: import.meta.dir,
			env: { PATH: globalThis.process.env.PATH ?? '', ...env },
			stdout: 'pipe',
			stderr: 'pipe',
		});
		const [exitCode, stderr] = await Promise.all([
			child.exited,
			new Response(child.stderr).text(),
		]);
		return { exitCode, stderr };
	};

	it('rejects partial module selection because generation is all-or-nothing', async () => {
		const { exitCode, stderr } = await runCli();
		expect(exitCode).not.toBe(0);
		expect(stderr).toContain('module');
	});

	it('validates retired flags before an untrusted preview fixture export', async () => {
		const { exitCode, stderr } = await runCli({
			VERCEL_ENV: 'preview',
			VERCEL_GIT_COMMIT_REF: 'feature/untrusted-preview',
		});
		expect(exitCode).not.toBe(0);
		expect(stderr).toContain('module');
	});
});

describe('raceWithStallGuard', () => {
	const spyTimers = () => {
		const calls: { set: number; clear: number; clearedId?: unknown; setId?: unknown } = {
			set: 0,
			clear: 0,
		};
		const timers = {
			set: (fn: () => void, ms: number) => {
				calls.set += 1;
				const id = setTimeout(fn, ms);
				calls.setId = id;
				return id;
			},
			clear: (id: ReturnType<typeof setTimeout>) => {
				calls.clear += 1;
				calls.clearedId = id;
				clearTimeout(id);
			},
		};
		return { calls, timers };
	};

	it('resolves with the work result and clears the stall timer', async () => {
		const { calls, timers } = spyTimers();
		const out = await raceWithStallGuard(Promise.resolve('ok'), 60_000, timers);
		expect(out).toBe('ok');
		expect(calls.set).toBe(1);
		expect(calls.clear).toBe(1);
		expect(calls.clearedId).toBe(calls.setId);
	});

	it('clears the timer on the rejection path too', async () => {
		const { calls, timers } = spyTimers();
		await expect(
			raceWithStallGuard(Promise.reject(new Error('boom')), 60_000, timers),
		).rejects.toThrow('boom');
		expect(calls.clear).toBe(1);
	});

	it('rejects when the work outlives the timeout', async () => {
		const { calls, timers } = spyTimers();
		const never = new Promise<string>(() => {});
		await expect(raceWithStallGuard(never, 5, timers)).rejects.toThrow(
			'CMS read timed out after 5ms',
		);
		expect(calls.clear).toBe(1);
	});
});
