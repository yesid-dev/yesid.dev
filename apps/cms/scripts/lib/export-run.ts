/**
 * One export, for fixture and live content alike:
 * read content, add its images, validate everything, then write modules and images.
 * Nothing is written until the complete export is valid.
 */
import { basename, dirname, resolve } from 'node:path';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type { ExportData } from '../export-data';
import { readCache, writeCache } from './cache';
import { addCmsImages, addPlaceholderImages, type CmsImageOptions } from './cms-images';
import { emitModule } from './emitters/emit-module';
import { buildEmitConfigs } from './export-modules';
import {
	createFixtureSource,
	directusSource,
	ExportValidationError,
	readExport,
	validateExport,
	validateImages,
	type ExportSource,
} from './export-pipeline';
import type { CmsSchema } from './fetchers/types';
import { log } from './log';
import { addMirroredImages, STATIC_ROOT } from './mirrored-images';
import { commitImages, type ImageWrite } from './responsive-images';
import { createClient } from './sdk';

const REPO_ROOT = resolve(import.meta.dirname, '../../../..');
const FIXTURE_PATH = resolve(REPO_ROOT, 'packages/shared/fixtures/export-data.json');
const IMAGE_CACHE_ROOT = resolve(REPO_ROOT, 'apps/web/.cache/cms-media');

export interface ExportOptions {
	source: 'fixture' | 'live';
	/** Where the generated modules go. */
	emitDir: string;
	directusUrl: string;
	token: string;
	/** Read and validate, then stop before writing. */
	dryRun?: boolean;
	/** `fail` refuses the cached snapshot when the CMS cannot be read. */
	policy: 'fail' | 'soft';
	/** Replaces the CMS or the fixture in tests. */
	contentSource?: ExportSource;
	/** Isolated image folders and transport for tests. */
	mediaOptions?: Pick<CmsImageOptions, 'staticRoot' | 'cacheRoot' | 'fetcher'>;
}

interface ExportContent {
	source: 'fixture' | 'live' | 'cache';
	data: ExportData;
	images: ImageWrite[];
}

const FETCH_TIMEOUT_MS = 60_000;

/** Reject when `work` stalls, and never leave a timer holding the process open. */
export async function raceWithStallGuard<T>(
	work: Promise<T>,
	timeoutMs: number,
	timers: {
		set: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
		clear: (id: ReturnType<typeof setTimeout>) => void;
	} = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) },
): Promise<T> {
	let stallTimer: ReturnType<typeof setTimeout> | undefined;
	const stalled = new Promise<never>((_, reject) => {
		stallTimer = timers.set(
			() => reject(new Error(`CMS read timed out after ${timeoutMs}ms`)),
			timeoutMs,
		);
	});
	try {
		return await Promise.race([work, stalled]);
	} finally {
		if (stallTimer !== undefined) timers.clear(stallTimer);
	}
}

function validate(data: ExportData, source: 'fixture' | 'live'): void {
	try {
		validateExport(data, { source, warn: log.warn });
	} catch (error) {
		// Invalid content is never a reason to fall back to the cache.
		throw new ExportValidationError((error as Error).message);
	}
}

async function fixtureSource(): Promise<ExportSource> {
	const snapshot = await readCache(FIXTURE_PATH);
	if (!snapshot) throw new Error(`Missing export fixture: ${FIXTURE_PATH}`);
	return createFixtureSource(snapshot);
}

async function readContent(options: ExportOptions): Promise<ExportContent> {
	const { source, directusUrl, token } = options;
	let data: ExportData;
	if (source === 'fixture') {
		data = await readExport(options.contentSource ?? (await fixtureSource()));
	} else {
		const cms = options.contentSource ?? directusSource({ client: createClient<CmsSchema>(directusUrl, token) });
		data = await raceWithStallGuard(readExport(cms), FETCH_TIMEOUT_MS);
	}

	const images = await addMirroredImages(data);
	if (source === 'fixture') addPlaceholderImages(data);
	validate(data, source);
	if (source === 'live') {
		images.push(
			...(await addCmsImages(data, {
				directusUrl,
				token,
				staticRoot: STATIC_ROOT,
				cacheRoot: IMAGE_CACHE_ROOT,
				...options.mediaOptions,
			})),
		);
		validateImages(data);
	}
	return { source, data, images };
}

/** The last valid live export, for local work without the CMS. Its images are already on disk. */
async function readLastExport(cachePath: string): Promise<ExportContent | undefined> {
	const data = await readCache(cachePath).catch((error: Error) => {
		log.error(`cache read failed: ${error.message}`);
		return null;
	});
	if (!data) return undefined;
	try {
		validateExport(data, { source: 'live', warn: log.warn });
	} catch (error) {
		throw new Error(`CMS cache is stale: ${(error as Error).message}`, { cause: error });
	}
	return { source: 'cache', data, images: [] };
}

/** The Directus client rejects with plain objects as well as errors. */
function reasonOf(error: unknown): string {
	const { message, errors, response } = (error ?? {}) as {
		message?: string;
		errors?: readonly { message: string }[];
		response?: { status: number };
	};
	if (message) return message;
	const details = Array.isArray(errors) ? errors.map((entry) => entry.message).join('; ') : '';
	return details || (response ? `CMS answered ${response.status}` : 'unknown error');
}

export function fallbackBanner(fetchError: string): string {
	return [
		'!!==================================================================!!',
		'!!  CONTENT FALLBACK IN USE: BUILD IS NOT LIVE CMS CONTENT',
		'!!  source: .cms-cache.json, the last valid live export',
		`!!  fetch error: ${fetchError}`,
		'!!  Fix the CMS connection and run export:fallbacks again before',
		'!!  trusting this build output.',
		'!!==================================================================!!',
	].join('\n');
}

/** Write modules whose text changed, so unchanged files keep their modification time. */
async function writeModules(modules: readonly { path: string; text: string }[]): Promise<void> {
	let written = 0;
	for (const { path, text } of modules) {
		if ((await readFile(path, 'utf8').catch(() => undefined)) === text) continue;
		await mkdir(dirname(path), { recursive: true });
		await writeFile(path, text);
		written += 1;
	}
	log.info(`wrote ${written} of ${modules.length} module(s).`);
}

/** Generated copies of CMS originals. Committed images live elsewhere. */
const generatedImageRoot = (staticRoot = STATIC_ROOT) => resolve(staticRoot, 'images/cms');

/**
 * Export content into `emitDir` and return where it came from with the generated file names.
 * Returns undefined when neither the CMS nor an allowed cache could supply content.
 */
export async function exportContent(
	options: ExportOptions,
): Promise<{ source: ExportContent['source']; files: string[] } | undefined> {
	const { emitDir, directusUrl } = options;
	const cachePath = resolve(emitDir, '.cms-cache.json');
	let content: ExportContent | undefined;
	try {
		content = await readContent(options);
	} catch (error) {
		const invalid = error instanceof z.ZodError || error instanceof ExportValidationError;
		if (options.source === 'fixture' || invalid) throw error;
		const message = reasonOf(error);
		log.warn(`live export failed: ${message}`);
		if (options.policy === 'fail') return undefined;
		content = await readLastExport(cachePath);
		if (!content) {
			log.error('No live content or cache available; nothing was written.');
			return undefined;
		}
		console.error(fallbackBanner(message));
	}

	const configs = buildEmitConfigs(content.data, emitDir);
	const files = configs.map(({ filePath }) => basename(filePath));
	if (options.dryRun) return { source: content.source, files };

	const modules = configs.map((config) => ({ path: config.filePath, text: emitModule(config) }));
	if (content.source !== 'cache') {
		await rm(generatedImageRoot(options.mediaOptions?.staticRoot), { recursive: true, force: true });
	}
	await commitImages(content.images);
	await writeModules(modules);
	if (content.source === 'live') await writeCache(cachePath, content.data, directusUrl);
	return { source: content.source, files };
}
