#!/usr/bin/env bun
/**
 * Generate ephemeral runtime modules before web dev, test, check and build.
 * Local, CI and every Vercel preview use the shared fixture without credentials or network.
 * Vercel production always requires live content and refuses fixture mode.
 * EXPORT_FALLBACKS_SOURCE=live selects live export with local cache fallback.
 * Missing live content and cache fails the export.
 */

import { parseArgs } from 'node:util';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import { EXPORTED_MODULE_FILES } from './lib/export-manifest';
import { VARIANT_ALGORITHM_REVISION } from './lib/variant-config';
import type { ModuleEmitConfig } from './lib/emitters/emit-module';
import type { ExportSource } from './lib/export-pipeline';
import type { ExportData } from './export-data';
import type { AssetsManifest } from './lib/assets-manifest';
import type { CmsSchema } from './lib/fetchers/types';
import type { PreparedMediaVariants } from './lib/media-variants';
import type { BuildMediaOptions } from './lib/build-media';

const PREFIX = '[export-fallbacks]';
const log = {
	info: (...parts: unknown[]) => console.log(PREFIX, ...parts),
	warn: (...parts: unknown[]) => console.warn(PREFIX, '[warn]', ...parts),
	error: (...parts: unknown[]) => console.error(PREFIX, '[error]', ...parts),
};

// Anchor output paths to the script's own location so cwd does not matter.
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_WEB_CONTENT_DIR = resolve(SCRIPT_DIR, '../../web/src/lib/content');
const EXPORT_FIXTURE_PATH = resolve(SCRIPT_DIR, '../../../packages/shared/fixtures/export-data.json');
const ASSETS_MANIFEST_PATH = resolve(SCRIPT_DIR, '../fixtures/assets-manifest.json');
const ASSETS_ID_MAP_PATH = resolve(SCRIPT_DIR, '../../../packages/shared/fixtures/assets-id-map.json');
const VARIANT_RECEIPT_PATH = resolve(SCRIPT_DIR, '../fixtures/media-variants-receipt.json');
const FINGERPRINT_FILE = '.export-fingerprint.json';

function readAssetManifest(): AssetsManifest {
	return JSON.parse(readFileSync(ASSETS_MANIFEST_PATH, 'utf8')) as AssetsManifest;
}

function readAssetIdMap(): Record<string, string> {
	return JSON.parse(readFileSync(ASSETS_ID_MAP_PATH, 'utf8')) as Record<string, string>;
}

function generatedMediaRoot(opts: RunOptions): string {
	const staticRoot = opts.mediaOptions?.staticRoot ?? resolve(SCRIPT_DIR, '../../web/static');
	return resolve(staticRoot, 'images/cms');
}

/** This directory contains generated media only, never committed mirrors. */
async function clearGeneratedMedia(opts: RunOptions): Promise<void> {
	await rm(generatedMediaRoot(opts), { recursive: true, force: true });
}

function sha256File(path: string): string {
	if (!existsSync(path)) return 'missing';
	return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function computeFixtureFingerprint(emitDir: string): string {
	return JSON.stringify({
		exportData: sha256File(EXPORT_FIXTURE_PATH),
		assetsManifest: sha256File(ASSETS_MANIFEST_PATH),
		assetsIdMap: sha256File(ASSETS_ID_MAP_PATH),
		variantReceipt: sha256File(VARIANT_RECEIPT_PATH),
		variantAlgorithmRevision: VARIANT_ALGORITHM_REVISION,
		emitDir: resolve(emitDir),
	});
}

function canSkipFixtureExport(emitDir: string, fingerprint: string, opts: RunOptions): boolean {
	if (existsSync(generatedMediaRoot(opts))) return false;
	const fpPath = resolve(emitDir, FINGERPRINT_FILE);
	if (!existsSync(fpPath)) return false;
	try {
		if (readFileSync(fpPath, 'utf8').trim() !== fingerprint) return false;
	} catch {
		return false;
	}
	return EXPORTED_MODULE_FILES.every((fileName) => existsSync(resolve(emitDir, fileName)));
}

export interface RunOptions {
	directusUrl: string;
	token: string;
	dryRun: boolean;
	source?: 'fixture' | 'live';
	/** Where to write emitted .ts modules. Defaults to apps/web/src/lib/content. */
	emitDir?: string;
	/** Trusted targets fail on fetch errors; local live exports may use cache. */
	policy?: FallbackPolicy;
	/** Injectable source adapter for exercising the live export without CMS access. */
	contentSource?: ExportSource;
	/** Isolated media roots and transport for offline integration tests. */
	mediaOptions?: Pick<BuildMediaOptions, 'staticRoot' | 'cacheRoot' | 'fetcher'>;
}

/**
 * Promise.race against a stall timer that is always cleared in finally so a
 * resolved export never holds the event loop open.
 */
export async function raceWithStallGuard<T>(
	work: Promise<T>,
	timeoutMs: number,
	timers: {
		set: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
		clear: (id: ReturnType<typeof setTimeout>) => void;
	} = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) },
): Promise<T> {
	let stallTimer: ReturnType<typeof setTimeout> | undefined;
	const timeoutReject = new Promise<never>((_, reject) => {
		stallTimer = timers.set(
			() => reject(new Error(`fetchAll timed out after ${timeoutMs}ms`)),
			timeoutMs,
		);
	});
	try {
		return await Promise.race([work, timeoutReject]);
	} finally {
		if (stallTimer !== undefined) timers.clear(stallTimer);
	}
}

/** Timeout (ms) for the entire fetchAll operation before falling back to cache. */
const FETCH_ALL_TIMEOUT_MS = 60_000;
type Env = Record<string, string | undefined>;

type MirroredAssetsManifest = Pick<AssetsManifest, 'sourceRoot'> & {
	assets: readonly Pick<AssetsManifest['assets'][number], 'legacyPath' | 'sha256'>[];
};

interface FetchedExport {
	data: ExportData;
	preparedMediaVariants?: PreparedMediaVariants;
}

export function verifyMirroredMediaAssetsFromManifest(
	manifest: MirroredAssetsManifest,
	ids: Readonly<Record<string, string>>,
	repoRoot = resolve(SCRIPT_DIR, '../../..'),
): { assets: Readonly<Record<string, string>>; digests: ReadonlyMap<string, string> } {
	const staticRoot = resolve(repoRoot, manifest.sourceRoot);
	const mirrored: Record<string, string> = {};
	const digests = new Map<string, string>();
	const missingIds: string[] = [];
	const missingFiles: string[] = [];
	const mismatchedFiles: string[] = [];

	for (const item of manifest.assets) {
		const id = ids[item.legacyPath];
		if (!id) {
			missingIds.push(item.legacyPath);
			continue;
		}
		const filePath = resolve(staticRoot, item.legacyPath);
		if (!existsSync(filePath)) {
			missingFiles.push(item.legacyPath);
			continue;
		}
		const digest = createHash('sha256').update(readFileSync(filePath)).digest('hex');
		if (!item.sha256 || digest !== item.sha256) mismatchedFiles.push(item.legacyPath);
		digests.set(item.legacyPath, digest);
		mirrored[id] = `/${item.legacyPath}`;
	}

	if (missingIds.length > 0) {
		throw new Error(
			`[media-assets] missing Directus UUID(s) in assets-id-map.json: ${missingIds.join(', ')}`,
		);
	}
	if (missingFiles.length > 0) {
		throw new Error(
			`[media-assets] missing mirrored static asset file(s) under ${manifest.sourceRoot}: ${missingFiles.join(', ')}`,
		);
	}
	if (mismatchedFiles.length > 0) {
		throw new Error(
			`[media-assets] sha256 mismatch for mirrored asset(s): ${mismatchedFiles.join(', ')}`,
		);
	}
	return { assets: mirrored, digests };
}

export function buildMirroredMediaAssetsFromManifest(
	manifest: MirroredAssetsManifest,
	ids: Readonly<Record<string, string>>,
	repoRoot = resolve(SCRIPT_DIR, '../../..'),
): Readonly<Record<string, string>> {
	return verifyMirroredMediaAssetsFromManifest(manifest, ids, repoRoot).assets;
}

export function buildMirroredMediaAssets(): Readonly<Record<string, string>> {
	return verifyMirroredMediaAssetsFromManifest(readAssetManifest(), readAssetIdMap()).assets;
}

function isTrustedVercelExportTarget(env: Env): boolean {
	return env.VERCEL_ENV === 'production';
}

export function resolveContentSource(env: Env = process.env): 'live' | 'fixture' {
	if (env.EXPORT_FALLBACKS_SOURCE === 'fixture' && isTrustedVercelExportTarget(env)) {
		throw new Error(
			'Trusted CMS builds refuse EXPORT_FALLBACKS_SOURCE=fixture; a live export is required.',
		);
	}
	if (isTrustedVercelExportTarget(env)) return 'live';
	if (env.VERCEL_ENV) {
		if (env.EXPORT_FALLBACKS_SOURCE === 'live') {
			log.warn(
				`Ignoring EXPORT_FALLBACKS_SOURCE=live on untrusted Vercel target ${env.VERCEL_ENV}; using fixture without CMS access.`,
			);
		}
		return 'fixture';
	}
	return env.EXPORT_FALLBACKS_SOURCE === 'live' ? 'live' : 'fixture';
}

export type FallbackPolicy = 'fail' | 'soft';

/** Trusted targets never fall back, regardless of the operator flag. */
export function resolveFallbackPolicy(env: Env = process.env): FallbackPolicy {
	return isTrustedVercelExportTarget(env) ? 'fail' : 'soft';
}

/** Where the run's emitted content came from; 'none' means nothing was emitted. */
export type ContentSource = 'live' | 'cache' | 'fixture' | 'none';

export interface RunOutcome {
	source: ContentSource;
	/** Number of modules emitted (0 when skipped via fingerprint hit or dry-run). */
	emitted: number;
}

/**
 * Pure exit-code decision so the policy matrix is unit-testable: under 'fail'
 * any non-live outcome fails; every policy fails when no content source exists.
 */
export function decideExit(outcome: RunOutcome, policy: FallbackPolicy): number {
	return outcome.source === 'none' || (policy === 'fail' && outcome.source !== 'live') ? 1 : 0;
}

/** Unmissable stderr banner for soft-policy fallbacks. */
export function fallbackBannerLines(source: 'cache', fetchError: string): string[] {
	const detail = 'emitting from .cms-cache.json (last-known-good snapshot), NOT the live CMS';
	return [
		'!!==================================================================!!',
		'!!  CONTENT FALLBACK IN USE: BUILD IS NOT LIVE CMS CONTENT           ',
		`!!  source: ${source}`,
		`!!  ${detail}`,
		`!!  fetch error: ${fetchError}`,
		'!!  Fix CMS connectivity and re-run export:fallbacks before          ',
		'!!  trusting this build output.                        ',
		'!!==================================================================!!',
	];
}

function logFallbackBanner(source: 'cache', fetchError: string): void {
	for (const line of fallbackBannerLines(source, fetchError)) console.error(line);
}

async function fetchAll(opts: RunOptions): Promise<FetchedExport> {
	log.info(`fetch: source=${opts.directusUrl}`);
	if (opts.dryRun) {
		log.info('  dry-run: would fetch the complete export registry');
		return { data: {} };
	}

	const [
		{ createClient },
		pipeline,
		{ EXPORT_MODULES },
		{ prepareMediaVariants },
		{ prepareBuildMedia },
	] = await Promise.all([
		import('./lib/sdk'),
		import('./lib/export-pipeline'),
		import('./lib/export-modules'),
		import('./lib/media-variants'),
		import('./lib/build-media'),
	]);
	const { directusSource, readExport, validateMediaOutputs, ExportValidationError } = pipeline;
	const runValidateExport: typeof pipeline.validateExport = pipeline.validateExport;

	let preparedMediaVariants: PreparedMediaVariants | undefined;
	let verifiedMirrors: ReturnType<typeof verifyMirroredMediaAssetsFromManifest> | undefined;
	const assetManifest = readAssetManifest();
	const getVerifiedMirrors = () => {
		verifiedMirrors ??= verifyMirroredMediaAssetsFromManifest(assetManifest, readAssetIdMap());
		return verifiedMirrors;
	};
	const client = createClient<CmsSchema>(opts.directusUrl, opts.token);
	const source =
		opts.contentSource ??
		directusSource({
			client,
			mediaAssets: () => getVerifiedMirrors().assets,
			mediaVariants: async () => {
				preparedMediaVariants = await prepareMediaVariants(assetManifest, undefined, {
					sourceDigests: getVerifiedMirrors().digests,
				});
				return preparedMediaVariants.data;
			},
		});
	const fetchAllInner = () =>
		readExport(
			source,
			EXPORT_MODULES.filter((module) => module.fetchKind === 'network'),
		);

	const out = await raceWithStallGuard(fetchAllInner(), FETCH_ALL_TIMEOUT_MS);

	// Local image encoding is deliberately outside the CMS network stall budget.
	const local = await readExport(
		source,
		EXPORT_MODULES.filter((module) => module.fetchKind === 'local'),
	);
	const data = { ...out, ...local };
	try {
		runValidateExport(data, { source: 'live', warn: (message) => log.warn(message) });
	} catch (error) {
		throw new ExportValidationError((error as Error).message);
	}
	const generated = await prepareBuildMedia(data, {
		directusUrl: opts.directusUrl,
		token: opts.token,
		staticRoot: resolve(SCRIPT_DIR, '../../web/static'),
		cacheRoot: resolve(SCRIPT_DIR, '../../web/.cache/cms-media'),
		...opts.mediaOptions,
	});
	try {
		validateMediaOutputs(data);
	} catch (error) {
		throw new ExportValidationError((error as Error).message);
	}
	return {
		data,
		preparedMediaVariants: {
			data: generated.data,
			writes: [...(preparedMediaVariants?.writes ?? []), ...generated.writes],
		},
	};
}

/** Emit only after the complete registry and live-content validators pass, preserving unchanged mtimes. */
async function emitAll(
	configs: readonly ModuleEmitConfig[],
	opts: RunOptions,
): Promise<number> {
	const { emitModule } = await import('./lib/emitters/emit-module');
	const emitDir = opts.emitDir ?? DEFAULT_WEB_CONTENT_DIR;
	log.info(`emit: target=${emitDir}`);

	await mkdir(emitDir, { recursive: true });
	let written = 0;
	for (const cfg of configs) {
		const content = emitModule(cfg);
		const target = Bun.file(cfg.filePath);
		if ((await target.exists()) && (await target.text()) === content) {
			continue;
		}
		await Bun.write(cfg.filePath, content);
		written += 1;
		log.info(`  ${relative(emitDir, cfg.filePath)} (${content.length} bytes)`);
	}
	log.info(`emit: wrote ${written}/${configs.length} module(s).`);

	return configs.length;
}

function cachePath(opts: RunOptions): string {
	return resolve(opts.emitDir ?? DEFAULT_WEB_CONTENT_DIR, '.cms-cache.json');
}

async function writeCache(data: ExportData, opts: RunOptions): Promise<void> {
	const { writeCache: persistCache } = await import('./lib/cache');
	const path = cachePath(opts);
	await persistCache(path, data, opts.directusUrl);
	log.info(`cache: wrote ${path}`);
}

export async function run(opts: RunOptions): Promise<RunOutcome> {
	const source = resolveContentSource({
		...process.env,
		EXPORT_FALLBACKS_SOURCE: opts.source ?? process.env.EXPORT_FALLBACKS_SOURCE,
	});
	if (source === 'fixture') {
		// Defense in depth for callers that bypass the CLI pre-auth gate.
		resolveContentSource({ ...process.env, EXPORT_FALLBACKS_SOURCE: 'fixture' });
		if (opts.policy === 'fail') throw new Error('Trusted CMS builds refuse fixture exports.');

		const emitDir = opts.emitDir ?? DEFAULT_WEB_CONTENT_DIR;
		const useFingerprint = !opts.dryRun && !opts.contentSource;
		const fingerprint = useFingerprint ? computeFixtureFingerprint(emitDir) : undefined;
		if (fingerprint && canSkipFixtureExport(emitDir, fingerprint, opts)) {
			log.info(`fixture: unchanged (${emitDir}); skipped re-export.`);
			return { source: 'fixture', emitted: 0 };
		}

		const [
			{ readCache },
			pipeline,
			{ buildEmitConfigs },
			{ prepareMediaVariants, writeMediaVariants },
			{ fixtureMedia },
		] = await Promise.all([
			import('./lib/cache'),
			import('./lib/export-pipeline'),
			import('./lib/export-modules'),
			import('./lib/media-variants'),
			import('./lib/content-media'),
		]);
		const { createFixtureSource, readExport } = pipeline;
		const runValidateExport: typeof pipeline.validateExport = pipeline.validateExport;

		const snapshot = await readCache(EXPORT_FIXTURE_PATH);
		if (!snapshot) throw new Error(`Missing export fixture: ${EXPORT_FIXTURE_PATH}`);
		const assetManifest = readAssetManifest();
		const mirrored = verifyMirroredMediaAssetsFromManifest(assetManifest, readAssetIdMap());
		snapshot.mediaAssets = mirrored.assets;
		const prepared = await prepareMediaVariants(assetManifest, undefined, {
			sourceDigests: mirrored.digests,
		});
		snapshot.mediaVariants = prepared.data;
		const data = await readExport(opts.contentSource ?? createFixtureSource(snapshot));
		fixtureMedia(data);
		runValidateExport(data);
		const configs = buildEmitConfigs(data, emitDir);
		if (opts.dryRun) return { source: 'fixture', emitted: 0 };
		await clearGeneratedMedia(opts);
		await writeMediaVariants(prepared);
		log.info(`fixture media-variants: wrote ${prepared.writes.length} file(s).`);
		const emitted = await emitAll(configs, opts);
		if (fingerprint) {
			await Bun.write(resolve(emitDir, FINGERPRINT_FILE), `${fingerprint}\n`);
		}
		return { source: 'fixture', emitted };
	}

	const [
		{ z },
		{ readCache },
		pipeline,
		{ buildEmitConfigs },
		{ writeMediaVariants },
	] = await Promise.all([
		import('zod'),
		import('./lib/cache'),
		import('./lib/export-pipeline'),
		import('./lib/export-modules'),
		import('./lib/media-variants'),
	]);
	const { ExportValidationError } = pipeline;
	const runValidateExport: typeof pipeline.validateExport = pipeline.validateExport;

	const policy = resolveFallbackPolicy() === 'fail' ? 'fail' : (opts.policy ?? 'soft');
	log.info(`mode=${opts.dryRun ? 'dry-run' : 'live'} target=${opts.directusUrl} policy=${policy}`);

	let data: ExportData;
	let preparedMediaVariants: PreparedMediaVariants | undefined;
	let dataFromCache = false;
	try {
		const fetched = await fetchAll(opts);
		data = fetched.data;
		preparedMediaVariants = fetched.preparedMediaVariants;
	} catch (fetchErr) {
		if (fetchErr instanceof z.ZodError || fetchErr instanceof ExportValidationError) throw fetchErr;
		const fetchMsg = (fetchErr as Error).message;
		log.warn(`fetch failed: ${fetchMsg}`);
		if (policy === 'fail') {
			log.error(
				`BUILD FAILED (VERCEL_ENV=${process.env.VERCEL_ENV ?? 'unset'}): live CMS export failed and ` +
					'Fallbacks are forbidden on this trusted Vercel target. ' +
					'Verify its target-specific Build Bot token and pinned CMS URL. ' +
					'The prior deploy stays live until this build succeeds.',
			);
			return { source: 'none', emitted: 0 };
		}
		log.warn('attempting cache fallback...');
		const cached = await readCache(cachePath(opts)).catch((err) => {
			log.error(`cache read failed: ${(err as Error).message}`);
			return null;
		});
		if (!cached) {
			log.error('No live content or cache available; export failed without emitting.');
			return { source: 'none', emitted: 0 };
		}
		logFallbackBanner('cache', fetchMsg);
		log.info('cache fallback active: emitting from last-known-good snapshot.');
		data = cached;
		dataFromCache = true;
	}

	if (opts.dryRun) {
		log.info('dry-run complete: skipped emit and cache write');
		return { source: 'live', emitted: 0 };
	}

	const emitDir = opts.emitDir ?? DEFAULT_WEB_CONTENT_DIR;
	if (dataFromCache) {
		try {
			runValidateExport(data, { source: 'live', warn: (message) => log.warn(message) });
		} catch (error) {
			throw new Error(`CMS cache is stale: ${(error as Error).message}`, { cause: error });
		}
	}
	const configs = buildEmitConfigs(data, emitDir);
	if (!dataFromCache) await clearGeneratedMedia(opts);
	if (preparedMediaVariants) {
		await writeMediaVariants(preparedMediaVariants);
		log.info(`media-variants: wrote ${preparedMediaVariants.writes.length} file(s).`);
	}
	const emittedCount = await emitAll(configs, opts);
	await rm(resolve(emitDir, FINGERPRINT_FILE), { force: true });
	if (dataFromCache) {
		log.info('cache: skipped re-write (data sourced from cache).');
	} else {
		await writeCache(data, opts);
	}
	log.info('done.');
	return { source: dataFromCache ? 'cache' : 'live', emitted: emittedCount };
}

async function main(): Promise<void> {
	// Resolve before authentication or argument parsing, including trusted fixture refusal.
	const source = resolveContentSource();
	const { values } = parseArgs({
		args: process.argv.slice(2),
		options: {
			'dry-run': { type: 'boolean', default: false },
			'emit-dir': { type: 'string' },
		},
		allowPositionals: false,
	});

	const dryRun = values['dry-run'] === true;
	const emitDir = typeof values['emit-dir'] === 'string' ? values['emit-dir'] : undefined;

	if (source === 'fixture') {
		await run({ source, directusUrl: 'fixture', token: '', dryRun, emitDir });
		return;
	}

	const [{ defaultDirectusUrl }, { getAdminToken }] = await Promise.all([
		import('./lib/sdk'),
		import('./lib/auth'),
	]);
	const url = defaultDirectusUrl();
	const policy = resolveFallbackPolicy();

	let token = '';
	if (!dryRun) {
		try {
			token = await getAdminToken(url);
		} catch (authErr) {
			if (policy === 'fail') {
				log.error(
					`BUILD FAILED (VERCEL_ENV=${process.env.VERCEL_ENV ?? 'unset'}): token resolution failed: ` +
						`${(authErr as Error).message}. Fallbacks are forbidden on ` +
						'Vercel production. Configure DIRECTUS_BUILD_TOKEN.',
				);
				process.exit(1);
			}
			log.warn(`auth failed: ${(authErr as Error).message}`);
			log.warn('continuing without token; will try cache fallback, else fail the export.');
		}
	}

	const outcome = await run({ source, directusUrl: url, token, dryRun, emitDir, policy });
	const exitCode = decideExit(outcome, policy);
	if (exitCode !== 0) process.exit(exitCode);
}

if (import.meta.main) {
	main().catch((err) => {
		log.error('FAILED:', err);
		process.exit(1);
	});
}
