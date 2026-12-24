#!/usr/bin/env bun
/**
 * Guarded wrapper for directus-sync push.
 *
 * `directus-sync push` can mutate production schema and delete tracked config
 * rows missing from the local dump. Production pushes require explicit env
 * acknowledgements, permissions are always excluded, and production pushes that
 * touch policies or permissions are refused.
 *
 * Per-environment file-FK protection:
 *   `directus_settings.{project_logo, public_foreground, public_favicon}` hold
 *   per-environment file UUIDs and are committed as null. Before pushing
 *   settings, this wrapper reads the target environment's live values, merges
 *   them into settings.json in place, and restores the backup in a finally block.
 */

import { readFileSync, writeFileSync, copyFileSync, unlinkSync, existsSync } from 'node:fs';
import { join as joinPath, resolve as resolvePath } from 'node:path';
import { getAdminToken } from './lib/auth';

function requireExactAcknowledgement<T>(actual: T, required: T, error: string): void {
	if (!Object.is(actual, required)) throw new Error(error);
}

export const PROD_DIRECTUS_URL = 'https://cms.yesid.dev';
export const PROD_SCHEMA_PUSH_ACK = 'sync-push-can-delete-cms-data';

export const PROTECTED_SETTINGS_FILE_FK_FIELDS = [
	'project_logo',
	'public_foreground',
	'public_favicon',
] as const;
type ProtectedField = (typeof PROTECTED_SETTINGS_FILE_FK_FIELDS)[number];

interface SettingsRow {
	[key: string]: unknown;
	project_logo?: string | null;
	public_foreground?: string | null;
	public_favicon?: string | null;
}

/** Merge live environment values into committed settings where the committed
 *  value is null and the live value is non-null.
 */
export function mergeProtectedSettingsFields(
	committed: SettingsRow[],
	liveValues: Partial<Record<ProtectedField, string | null>>,
): { merged: SettingsRow[]; mergedFields: ProtectedField[] } {
	if (committed.length === 0) return { merged: committed, mergedFields: [] };
	const row = committed[0]!;
	const mergedRow: SettingsRow = { ...row };
	const mergedFields: ProtectedField[] = [];
	for (const field of PROTECTED_SETTINGS_FILE_FK_FIELDS) {
		const liveValue = liveValues[field];
		if (mergedRow[field] === null && liveValue != null) {
			mergedRow[field] = liveValue;
			mergedFields.push(field);
		}
	}
	return { merged: [mergedRow, ...committed.slice(1)], mergedFields };
}

export interface SyncPushEnv {
	DIRECTUS_URL?: string;
	DIRECTUS_SYNC_ALLOW_PROD_SCHEMA_PUSH?: string;
	DIRECTUS_SYNC_PUSH_ACK?: string;
}

function isTruthy(value: string | undefined): boolean {
	return ['1', 'true', 'yes', 'y'].includes((value ?? '').toLowerCase());
}

function normalizeUrl(value: string | undefined): string {
	return (value || PROD_DIRECTUS_URL).replace(/\/+$/, '');
}

function readOptionValues(args: readonly string[], names: readonly string[]): string[] {
	const values: string[] = [];
	const shortName = names.find((name) => /^-[a-z]$/i.test(name));
	const forcePrefix = shortName === '-x' || shortName === '-o' ? 'f*' : '';
	for (let i = 0; i < args.length; i++) {
		const arg = args[i] ?? '';
		const compact = shortName
			? arg.match(new RegExp(`^-d*${forcePrefix}${shortName.slice(1)}(.*)$`))
			: null;
		if (compact) {
			values.push(compact[1] || args[++i] || '');
			continue;
		}
		const eq = arg.indexOf('=');
		const name = eq >= 0 ? arg.slice(0, eq) : arg;
		if (!names.includes(name)) continue;
		if (eq >= 0) values.push(arg.slice(eq + 1));
		else if (i + 1 < args.length) values.push(args[++i] ?? '');
	}
	return values;
}

function splitCsv(values: readonly string[]): string[] {
	return values
		.flatMap((value) => value.split(','))
		.map((value) => value.trim())
		.filter(Boolean);
}

function readLastCsvOption(args: readonly string[], names: readonly string[]): string[] {
	const value = readLastOptionValue(args, names);
	return value === undefined ? [] : splitCsv([value]);
}

function upsertCsvOption(
	args: readonly string[],
	names: readonly string[],
	optionName: string,
	value: string,
): string[] {
	const current = readLastCsvOption(args, names);
	if (current.includes(value)) return [...args];
	return [...args, optionName, [...current, value].join(',')];
}

export function buildDirectusSyncPushArgs(
	userArgs: readonly string[],
	env: SyncPushEnv,
): string[] {
	const targetUrl = resolveDirectusUrl(userArgs, env.DIRECTUS_URL);
	const isProd = new URL(targetUrl).hostname.replace(/\.$/, '') === 'cms.yesid.dev';

	if (isProd) {
		requireExactAcknowledgement(
			isTruthy(env.DIRECTUS_SYNC_ALLOW_PROD_SCHEMA_PUSH),
			true,
			`Refusing production sync:push to ${PROD_DIRECTUS_URL}. ` +
				`Set DIRECTUS_SYNC_ALLOW_PROD_SCHEMA_PUSH=1 and ` +
				`DIRECTUS_SYNC_PUSH_ACK=${PROD_SCHEMA_PUSH_ACK} after reviewing sync:diff.`,
		);
		requireExactAcknowledgement(
			env.DIRECTUS_SYNC_PUSH_ACK,
			PROD_SCHEMA_PUSH_ACK,
			`Missing production push ack. Expected ` +
				`DIRECTUS_SYNC_PUSH_ACK=${PROD_SCHEMA_PUSH_ACK}.`,
		);
	}

	const onlyCollections = readLastCsvOption(userArgs, ['--only-collections', '-o']);
	const excludeCollections = readLastCsvOption(userArgs, ['--exclude-collections', '-x']);

	if (onlyCollections.includes('permissions')) {
		throw new Error(
			'Refusing permissions sync:push. Permission changes require a separately reviewed targeted operation.',
		);
	}

	if (onlyCollections.length > 0 || excludeCollections.includes('permissions')) {
		return [...userArgs];
	}

	return upsertCsvOption(
		userArgs,
		['--exclude-collections', '-x'],
		'--exclude-collections',
		'permissions',
	);
}

export function readLastOptionValue(args: readonly string[], names: readonly string[]): string | undefined {
	const values = readOptionValues(args, names);
	return values.length > 0 ? values[values.length - 1] : undefined;
}

export function extractDirectusUrlOverride(args: readonly string[]): string | undefined {
	return readLastOptionValue(args, ['--directus-url', '-u']);
}

function resolveDirectusUrl(args: readonly string[], envUrl?: string): string {
	return normalizeUrl(extractDirectusUrlOverride(args) || envUrl);
}

export function extractCollectionsPathOverride(args: readonly string[]): string | undefined {
	const collectionsPath = readLastOptionValue(args, ['--collections-path']);
	if (collectionsPath) return collectionsPath;
	const dumpPath = readLastOptionValue(args, ['--dump-path']);
	if (dumpPath) return joinPath(dumpPath, 'collections');
	return undefined;
}

export function refuseUnsupportedConfigPathOverride(args: readonly string[]): void {
	if (readOptionValues(args, ['--config-path', '-c']).length > 0) {
		throw new Error(
			`[sync-push] --config-path override is not supported by the per-env settings preflight. ` +
				`Either remove --config-path to use apps/cms/directus-sync.config.cjs, ` +
				`or invoke directus-sync push directly (skipping per-env settings protection).`,
		);
	}
}

export function syncPushWillTouchSettings(args: readonly string[]): boolean {
	return syncPushWillTouchCollection(args, 'settings');
}

function syncPushWillTouchCollection(args: readonly string[], collection: string): boolean {
	if (args.includes('--no-collections')) {
		return false;
	}
	const onlyCollections = readLastCsvOption(args, ['--only-collections', '-o']);
	const excludeCollections = readLastCsvOption(args, ['--exclude-collections', '-x']);
	if (excludeCollections.includes(collection)) {
		return false;
	}
	if (onlyCollections.length > 0) {
		return onlyCollections.includes(collection);
	}
	return true;
}

function refuseProductionPolicySync(directusUrl: string, args: readonly string[]): void {
	if (new URL(directusUrl).hostname.replace(/\.$/, '') !== 'cms.yesid.dev') return;
	// Production policy and permission changes require a separately reviewed,
	// targeted operation so deferred grants are never pushed from the dump.
	if (['policies', 'permissions'].some((collection) => syncPushWillTouchCollection(args, collection))) {
		throw new Error(
			'[sync-push] Refusing production policy/permission sync:push: production intentionally ' +
				'lacks deferred asset-registry grants present in the repository dump. Narrow the push ' +
				'away from policies and permissions or use a separately reviewed targeted permission ' +
				'change. Existing push acknowledgements do not authorize adding grants.',
		);
	}
}

interface SettingsMergeContext {
	settingsPath: string;
	backupPath: string;
	restoreBackup: () => void;
}

async function preMergeProtectedSettings(
	cmsRoot: string,
	directusUrl: string,
	finalArgs: readonly string[],
): Promise<SettingsMergeContext> {
	// Read live values from the URL the push targets, and edit the settings.json it will send.
	refuseUnsupportedConfigPathOverride(finalArgs);
	const collectionsPathOverride = extractCollectionsPathOverride(finalArgs);
	const collectionsDir = collectionsPathOverride
		? (collectionsPathOverride.startsWith('/') ? collectionsPathOverride : joinPath(cmsRoot, collectionsPathOverride))
		: joinPath(cmsRoot, 'directus', 'collections');
	const settingsPath = joinPath(collectionsDir, 'settings.json');
	const backupPath = `${settingsPath}.merge-backup`;
	const noop: SettingsMergeContext = { settingsPath, backupPath, restoreBackup: () => {} };

	if (!syncPushWillTouchSettings(finalArgs)) return noop;
	if (!existsSync(settingsPath)) return noop;

	const committed = JSON.parse(readFileSync(settingsPath, 'utf8')) as SettingsRow[];
	if (committed.length === 0) return noop;

	const nullFks = PROTECTED_SETTINGS_FILE_FK_FIELDS.filter((f) => committed[0]![f] === null);
	if (nullFks.length === 0) return noop;

	// Fail closed when settings.json has null protected fields and push touches settings.
	let token: string;
	const directusTokenFallback = process.env.DIRECTUS_TOKEN;
	if (directusTokenFallback) {
		token = directusTokenFallback;
	} else {
		try {
			token = await getAdminToken(directusUrl);
		} catch (err) {
			throw new Error(
				`[sync-push] cannot authenticate for settings preflight (${err instanceof Error ? err.message : String(err)}). ` +
					`settings.json has null ${nullFks.join(', ')} which would wipe live env values on push. ` +
					`Set DIRECTUS_ADMIN_TOKEN (or DIRECTUS_TOKEN, or DIRECTUS_ADMIN_EMAIL + DIRECTUS_ADMIN_PASSWORD), ` +
					`or run with --exclude-collections settings.`,
			);
		}
	}

	const fieldList = nullFks.join(',');
	const liveRes = await fetch(`${directusUrl}/settings?fields=${fieldList}`, {
		headers: { Authorization: `Bearer ${token}` },
	});
	if (!liveRes.ok) {
		const body = await liveRes.text().catch(() => '');
		throw new Error(
			`[sync-push] failed to read live settings: ${liveRes.status} ${liveRes.statusText}. ` +
				`settings.json has null ${nullFks.join(', ')} which would wipe live env values on push. Aborting. ` +
				`Fix the auth/network/permission error and retry, or run with --exclude-collections settings.` +
				(body ? `\nResponse body: ${body.slice(0, 500)}` : ''),
		);
	}
	const liveJson = (await liveRes.json()) as { data?: Partial<Record<ProtectedField, string | null>> };
	const liveValues = liveJson.data ?? {};

	const { merged, mergedFields } = mergeProtectedSettingsFields(committed, liveValues);
	if (mergedFields.length === 0) {
		console.log(`[sync-push] settings: no per-env file FK values to merge (live env's ${nullFks.join(', ')} are all null too)`);
		return noop;
	}

	copyFileSync(settingsPath, backupPath);
	writeFileSync(settingsPath, `${JSON.stringify(merged, null, '\t')}\n`);
	console.log(`[sync-push] settings: merged live env values for ${mergedFields.join(', ')} into committed settings.json (backup at ${backupPath})`);

	return {
		settingsPath,
		backupPath,
		restoreBackup: () => {
			if (existsSync(backupPath)) {
				copyFileSync(backupPath, settingsPath);
				unlinkSync(backupPath);
				console.log(`[sync-push] settings.json restored from backup`);
			}
		},
	};
}

async function main(): Promise<void> {
	const {
		DIRECTUS_URL,
		DIRECTUS_SYNC_ALLOW_PROD_SCHEMA_PUSH,
		DIRECTUS_SYNC_PUSH_ACK,
	} = process.env;
	const finalArgs = buildDirectusSyncPushArgs(process.argv.slice(2), {
		DIRECTUS_URL,
		DIRECTUS_SYNC_ALLOW_PROD_SCHEMA_PUSH,
		DIRECTUS_SYNC_PUSH_ACK,
	});
	const cmsRoot = resolvePath(import.meta.dir, '..');
	const entrypoint = joinPath(
		cmsRoot,
		'node_modules',
		'directus-sync',
		'dist',
		'entrypoint.js',
	);

	const directusUrl = resolveDirectusUrl(finalArgs, process.env.DIRECTUS_URL);
	refuseProductionPolicySync(directusUrl, finalArgs);
	const mergeContext = await preMergeProtectedSettings(cmsRoot, directusUrl, finalArgs);

	let exitCode = 0;
	try {
		const proc = Bun.spawn({
			cmd: [process.execPath, entrypoint, 'push', ...finalArgs],
			cwd: cmsRoot,
			stdout: 'inherit',
			stderr: 'inherit',
			stdin: 'inherit',
		});
		exitCode = await proc.exited;
	} finally {
		// Restore before exiting: process.exit() inside try would leave the merged settings.json on disk.
		mergeContext.restoreBackup();
	}
	if (exitCode !== 0) process.exit(exitCode);
}

if (import.meta.main) {
	main().catch((err) => {
		console.error('[sync-push] FAILED:', err instanceof Error ? err.message : err);
		process.exit(1);
	});
}
