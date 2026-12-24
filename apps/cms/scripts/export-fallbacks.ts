#!/usr/bin/env bun
/**
 * Generate the ignored content modules before web dev, test, check and build.
 * Local, CI and every Vercel preview use the shared fixture without credentials or network.
 * Vercel production always requires live content and refuses fixture mode.
 * EXPORT_FALLBACKS_SOURCE=live selects a live export; without the CMS it reuses the last valid one.
 */

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { ExportOptions } from './lib/export-run';
import { log } from './lib/log';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');
export const DEFAULT_WEB_CONTENT_DIR = resolve(REPO_ROOT, 'apps/web/src/lib/content');
const STAMP_FILE = '.export-fingerprint.json';

type Env = Record<string, string | undefined>;

const isProduction = (env: Env): boolean => env.VERCEL_ENV === 'production';

export function resolveContentSource(env: Env = process.env): 'live' | 'fixture' {
	if (isProduction(env)) {
		if (env.EXPORT_FALLBACKS_SOURCE === 'fixture') {
			throw new Error('Trusted CMS builds refuse EXPORT_FALLBACKS_SOURCE=fixture; a live export is required.');
		}
		return 'live';
	}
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

/** Production never builds from cached content, whatever the operator asks. */
export function resolveFallbackPolicy(env: Env = process.env): 'fail' | 'soft' {
	return isProduction(env) ? 'fail' : 'soft';
}

/** Everything that decides what a fixture export writes: content, images, exporter, schemas, packages. */
const FIXTURE_INPUTS = ['apps/cms/scripts', 'apps/cms/fixtures', 'packages/shared/src', 'packages/shared/fixtures'];

function fixtureInputsHash(): string {
	const hash = createHash('sha256').update(readFileSync(resolve(REPO_ROOT, 'bun.lock')));
	for (const folder of FIXTURE_INPUTS) {
		const files = readdirSync(resolve(REPO_ROOT, folder), { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile() && !entry.name.includes('.test.'))
			.map((entry) => join(entry.parentPath, entry.name))
			.sort();
		for (const file of files) hash.update(file.slice(REPO_ROOT.length)).update(readFileSync(file));
	}
	return hash.digest('hex');
}

/** True when this folder already holds the modules these inputs produce. */
function isCurrent(emitDir: string, inputs: string): boolean {
	try {
		const stamp = JSON.parse(readFileSync(resolve(emitDir, STAMP_FILE), 'utf8')) as { inputs: string; files: string[] };
		return stamp.inputs === inputs && stamp.files.length > 0 && stamp.files.every((file) => existsSync(resolve(emitDir, file)));
	} catch {
		return false;
	}
}

export type RunOptions = Partial<ExportOptions>;

export interface RunOutcome {
	/** `current` means the modules already match their inputs; `none` means nothing could be exported. */
	source: 'live' | 'cache' | 'fixture' | 'current' | 'none';
	/** Number of modules this run produced. */
	emitted: number;
}

export async function run(options: RunOptions = {}): Promise<RunOutcome> {
	const source = resolveContentSource({ ...process.env, EXPORT_FALLBACKS_SOURCE: options.source ?? process.env.EXPORT_FALLBACKS_SOURCE });
	const policy = resolveFallbackPolicy() === 'fail' ? 'fail' : (options.policy ?? 'soft');
	if (source === 'fixture' && policy === 'fail') throw new Error('Trusted CMS builds refuse fixture exports.');

	const emitDir = options.emitDir ?? DEFAULT_WEB_CONTENT_DIR;
	const stampPath = resolve(emitDir, STAMP_FILE);
	const stamped = source === 'fixture' && !options.dryRun && !options.contentSource;
	const inputs = stamped ? fixtureInputsHash() : '';
	const staticRoot = options.mediaOptions?.staticRoot ?? resolve(REPO_ROOT, 'apps/web/static');
	// Downloaded CMS images belong to a live export, so their presence asks for a clean fixture export.
	if (stamped && !existsSync(resolve(staticRoot, 'images/cms')) && isCurrent(emitDir, inputs)) {
		log.info(`fixture unchanged; kept ${emitDir}.`);
		return { source: 'current', emitted: 0 };
	}

	// The exporter loads image and schema code, which an unchanged fixture never needs.
	const { exportContent } = await import('./lib/export-run');
	log.info(`source=${source} policy=${policy} target=${emitDir}`);
	// An interrupted export must not look current to the next one.
	if (!options.dryRun) rmSync(stampPath, { force: true });
	const exported = await exportContent({ directusUrl: '', token: '', ...options, source, policy, emitDir });
	if (!exported) return { source: 'none', emitted: 0 };
	if (options.dryRun) return { source: exported.source, emitted: 0 };
	if (stamped) writeFileSync(stampPath, `${JSON.stringify({ inputs, files: exported.files })}\n`);
	return { source: exported.source, emitted: exported.files.length };
}

/** Every policy fails without content, and `fail` accepts live content only. */
export function decideExit({ source }: RunOutcome, policy: 'fail' | 'soft'): number {
	return source === 'none' || (policy === 'fail' && source !== 'live') ? 1 : 0;
}

/** Without a token a local live export still tries its last valid snapshot. */
async function signIn(policy: 'fail' | 'soft'): Promise<Pick<ExportOptions, 'directusUrl' | 'token'>> {
	const [{ defaultDirectusUrl }, { getAdminToken }] = await Promise.all([import('./lib/sdk'), import('./lib/auth')]);
	const directusUrl = defaultDirectusUrl();
	try {
		return { directusUrl, token: await getAdminToken(directusUrl) };
	} catch (error) {
		if (policy === 'fail') throw error;
		log.warn(`sign-in failed: ${(error as Error).message}`);
		return { directusUrl, token: '' };
	}
}

async function main(): Promise<void> {
	// Resolve before reading arguments or signing in, so production refuses a fixture first.
	const source = resolveContentSource();
	const policy = resolveFallbackPolicy();
	const { values } = parseArgs({
		options: { 'dry-run': { type: 'boolean', default: false }, 'emit-dir': { type: 'string' } },
		allowPositionals: false,
	});
	const cms = source === 'live' ? await signIn(policy) : {};
	const outcome = await run({ ...cms, source, policy, dryRun: values['dry-run'], emitDir: values['emit-dir'] });
	if (decideExit(outcome, policy) === 0) return;
	if (policy === 'fail') {
		log.error(
			'BUILD FAILED: production requires a live CMS export. Check DIRECTUS_BUILD_TOKEN and the pinned CMS URL. ' +
				'The current deployment stays live until a build succeeds.',
		);
	}
	process.exit(1);
}

if (import.meta.main) {
	main().catch((error) => {
		log.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
		process.exit(1);
	});
}
