import { describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
	PERMISSIONS_PUSH_ACK,
	PROD_SCHEMA_PUSH_ACK,
	PROTECTED_SETTINGS_FILE_FK_FIELDS,
	buildDirectusSyncPushArgs,
	extractCollectionsPathOverride,
	extractDirectusUrlOverride,
	mergeProtectedSettingsFields,
	refuseUnsupportedConfigPathOverride,
	syncPushWillTouchSettings,
} from './sync-push';

describe('sync-push guard', () => {
	const LOCAL_ENV = { DIRECTUS_URL: 'http://localhost:8055' };
	const STAGING_ENV = { DIRECTUS_URL: 'https://staging.example.test' };
	const buildStaging = (args: readonly string[]) => buildDirectusSyncPushArgs(args, STAGING_ENV);

	it('guards explicit and default production targets', () => {
		for (const env of [{ DIRECTUS_URL: 'https://cms.yesid.dev' }, {}]) {
			expect(() => buildDirectusSyncPushArgs([], env)).toThrow(/Refusing production sync:push/);
		}
	});

	it('guards every production CLI override form against a stale local env', () => {
		for (const args of [
			['--directus-url', 'https://cms.yesid.dev'],
			['--directus-url=https://cms.yesid.dev/'],
			['-u', 'https://cms.yesid.dev/'],
			['-uhttps://cms.yesid.dev/'],
			['-duhttps://cms.yesid.dev/'],
			['-du', 'https://cms.yesid.dev/'],
			['-uhttp://localhost:8055', '-duhttps://cms.yesid.dev'],
			['-uhttps://CMS.YESID.DEV:443'],
			['-uhttps://cms.yesid.dev./'],
			['-uhttps://cms.yesid.dev/api'],
			['-uhttp://cms.yesid.dev'],
		]) {
			expect(() =>
				buildDirectusSyncPushArgs([...args, '--only-collections', 'settings'], LOCAL_ENV),
			).toThrow(/Refusing production sync:push/);
		}
	});

	it('appends one canonical exclusion without dropping the effective last value', () => {
		for (const [args, effective] of [
			[[], ''],
			[['--exclude-collections', 'dashboards,panels'], 'dashboards,panels'],
			[['-xpanels'], 'panels'],
			[['-dxpanels'], 'panels'],
			[['-fxpanels'], 'panels'],
			[['-dfxpanels'], 'panels'],
			[['-dffxpanels'], 'panels'],
			[['--exclude-collections', 'permissions', '-x', 'dashboards'], 'dashboards'],
		] as const) {
			const value = [effective, 'permissions'].filter(Boolean).join(',');
			expect(buildStaging(args)).toEqual([...args, '--exclude-collections', value]);
		}
	});

	it('does not add exclude when only-collections already narrows away from permissions', () => {
		expect(buildStaging(['--only-collections', 'settings'])).toEqual([
			'--only-collections',
			'settings',
		]);
	});

	it('refuses an explicit permissions-only push without permission ack', () => {
		for (const args of [
			['--only-collections', 'permissions'],
			['-opermissions'],
			['-dopermissions'],
			['-fopermissions'],
		]) {
			expect(() => buildStaging(args)).toThrow(/Refusing permissions sync:push/);
		}
	});

	it('uses only the last repeated collection selector', () => {
		expect(buildStaging(['-opermissions', '-osettings'])).toEqual(['-opermissions', '-osettings']);
		expect(() => buildStaging(['-osettings', '-opermissions'])).toThrow(
			/Refusing permissions sync:push/,
		);
	});

	it('allows deliberate production permissions push with both acks', () => {
		const args = buildDirectusSyncPushArgs(['--only-collections', 'permissions'], {
			DIRECTUS_URL: 'https://cms.yesid.dev',
			DIRECTUS_SYNC_ALLOW_PROD_SCHEMA_PUSH: '1',
			DIRECTUS_SYNC_PUSH_ACK: PROD_SCHEMA_PUSH_ACK,
			DIRECTUS_SYNC_INCLUDE_PERMISSIONS: '1',
			DIRECTUS_SYNC_PERMISSIONS_ACK: PERMISSIONS_PUSH_ACK,
		});
		expect(args).toEqual(['--only-collections', 'permissions']);
	});
});

function runOfflinePush(args: string[], extraEnv: Record<string, string> = {}) {
	const directory = mkdtempSync(join(tmpdir(), 'sync-push-guard-'));
	const preload = join(directory, 'offline.ts');
	writeFileSync(preload, `
		globalThis.fetch = async () => { throw new Error('NETWORK_BLOCKED'); };
		Bun.spawn = (options) => {
			console.log(JSON.stringify(options.cmd.slice(2)));
			return { exited: Promise.resolve(0) };
		};
	`);
	try {
		const result = Bun.spawnSync({
			cmd: [process.execPath, '--preload', preload, resolve(import.meta.dir, 'sync-push.ts'), ...args],
			env: {
				PATH: process.env.PATH ?? '',
				SystemRoot: process.env.SystemRoot ?? '',
				DIRECTUS_URL: 'https://cms.yesid.dev',
				DIRECTUS_SYNC_ALLOW_PROD_SCHEMA_PUSH: '1',
				DIRECTUS_SYNC_PUSH_ACK: PROD_SCHEMA_PUSH_ACK,
				...extraEnv,
			},
			stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
		});
		return {
			exitCode: result.exitCode,
			stdout: new TextDecoder().decode(result.stdout),
			stderr: new TextDecoder().decode(result.stderr),
		};
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

describe('production deferred asset-registry grants preflight', () => {
	it.each([
		['default push', [], {}],
		['policy-only push', ['--only-collections', 'policies'], {}],
		['last compact selector selecting policies', ['-oflows,operations', '-dfopolicies'], {}],
		['last exclusion retaining policies', ['-xpolicies,permissions,settings', '-xsettings'], {}],
		['production CLI override of a local environment', ['-uhttps://CMS.YESID.DEV.:443/', '-opolicies'], {
			DIRECTUS_URL: 'http://localhost:8055',
		}],
		['permissions push with both acknowledgements', ['--only-collections', 'permissions'], {
			DIRECTUS_SYNC_INCLUDE_PERMISSIONS: '1',
			DIRECTUS_SYNC_PERMISSIONS_ACK: PERMISSIONS_PUSH_ACK,
		}],
	] as const)('refuses %s before authentication or directus-sync execution', (_name, args, env) => {
		const result = runOfflinePush([...args], env);
		expect(result.exitCode).toBe(1);
		expect(result.stderr).toMatch(/deferred asset-registry grants that production intentionally lacks/);
		expect(result.stderr).not.toContain('NETWORK_BLOCKED');
		expect(result.stderr).not.toContain('cannot authenticate');
		expect(result.stdout).toBe('');
	});

	it.each([
		[['--only-collections', 'flows,operations'], {}],
		[['-opolicies', '-oflows,operations'], {}],
		[['--exclude-collections', 'policies,permissions,settings'], {}],
		[['--only-collections', 'policies'], { DIRECTUS_URL: 'http://localhost:8055' }],
	] as const)('preserves scoped or local push %j without reaching the network', (args, env) => {
		const result = runOfflinePush([...args], env);
		expect(result.exitCode).toBe(0);
		expect(result.stderr).toBe('');
		expect(JSON.parse(result.stdout)).toEqual(['push', ...args]);
	});

	it('preserves snapshot-only production pushes', () => {
		const result = runOfflinePush(['--no-collections']);
		expect(result.exitCode).toBe(0);
		expect(JSON.parse(result.stdout)).toEqual(['push', '--no-collections', '--exclude-collections', 'permissions']);
	});
});

describe('mergeProtectedSettingsFields (slice-18k #120 per-env file FK auto-merge)', () => {
	const baseRow = {
		project_name: 'yesid.dev CMS',
		project_color: '#E07800',
		project_logo: null,
		public_foreground: null,
		public_favicon: null,
		auth_login_attempts: 25,
	};

	it('merges live values into null committed fields', () => {
		const committed = [{ ...baseRow }];
		const live = {
			project_logo: 'aaaa1111-bbbb-2222-cccc-333344445555',
			public_foreground: 'eeee5555-ffff-6666-aaaa-7777bbbb8888',
			public_favicon: 'cccc9999-dddd-0000-eeee-111122223333',
		};
		const { merged, mergedFields } = mergeProtectedSettingsFields(committed, live);
		expect(mergedFields).toEqual([...PROTECTED_SETTINGS_FILE_FK_FIELDS]);
		expect(merged[0]!.project_logo).toBe('aaaa1111-bbbb-2222-cccc-333344445555');
		expect(merged[0]!.public_foreground).toBe('eeee5555-ffff-6666-aaaa-7777bbbb8888');
		expect(merged[0]!.public_favicon).toBe('cccc9999-dddd-0000-eeee-111122223333');
	});

	it('preserves non-protected fields untouched', () => {
		const committed = [{ ...baseRow }];
		const { merged } = mergeProtectedSettingsFields(committed, {
			project_logo: 'new-uuid',
		});
		expect(merged[0]!.project_name).toBe('yesid.dev CMS');
		expect(merged[0]!.project_color).toBe('#E07800');
		expect(merged[0]!.auth_login_attempts).toBe(25);
	});

	it('no-ops when all live values are null', () => {
		const committed = [{ ...baseRow }];
		const { merged, mergedFields } = mergeProtectedSettingsFields(committed, {
			project_logo: null,
			public_foreground: null,
			public_favicon: null,
		});
		expect(mergedFields).toEqual([]);
		expect(merged[0]!.project_logo).toBeNull();
	});

	it('does NOT overwrite committed non-null values with live values', () => {
		const committed = [{ ...baseRow, project_logo: 'committed-uuid' }];
		const { merged, mergedFields } = mergeProtectedSettingsFields(committed, {
			project_logo: 'live-uuid',
		});
		expect(mergedFields).toEqual([]);
		expect(merged[0]!.project_logo).toBe('committed-uuid');
	});

	it('partial merge: only merges fields where committed is null AND live is non-null', () => {
		const committed = [{ ...baseRow, project_logo: 'committed-logo' }];
		const { merged, mergedFields } = mergeProtectedSettingsFields(committed, {
			project_logo: 'live-logo-different',
			public_foreground: 'live-foreground',
		});
		expect(mergedFields).toEqual(['public_foreground']);
		expect(merged[0]!.project_logo).toBe('committed-logo');
		expect(merged[0]!.public_foreground).toBe('live-foreground');
	});

	it('empty committed array returns unchanged + no merge', () => {
		const { merged, mergedFields } = mergeProtectedSettingsFields([], {
			project_logo: 'x',
		});
		expect(merged).toEqual([]);
		expect(mergedFields).toEqual([]);
	});
});

describe('syncPushWillTouchSettings (slice-18k #120 settings-merge gating)', () => {
	it('returns true for default args (no --exclude, no --only, no --no-collections)', () => {
		expect(syncPushWillTouchSettings([])).toBe(true);
		expect(syncPushWillTouchSettings(['--debug'])).toBe(true);
	});

	it('returns false when --no-collections is passed (snapshot-only push)', () => {
		expect(syncPushWillTouchSettings(['--no-collections'])).toBe(false);
		expect(syncPushWillTouchSettings(['--no-collections', '--debug'])).toBe(false);
	});

	it('returns false when settings is in --exclude-collections', () => {
		expect(syncPushWillTouchSettings(['--exclude-collections', 'settings'])).toBe(false);
		expect(syncPushWillTouchSettings(['-x', 'settings'])).toBe(false);
		expect(syncPushWillTouchSettings(['--exclude-collections=settings'])).toBe(false);
	});

	it('does NOT treat directus_settings as equivalent to settings (only `settings` is the valid enum value per directus-sync 3.5.1)', () => {
		// directus_settings is the system-table name; directus-sync only accepts `settings` in its CLI enum.
		// Honoring directus_settings would silently no-op the preflight on a typo'd exclude flag while
		// the underlying CLI rejects the same flag at option-parse time.
		expect(syncPushWillTouchSettings(['--exclude-collections', 'directus_settings'])).toBe(true);
		expect(syncPushWillTouchSettings(['--only-collections', 'directus_settings'])).toBe(false);
	});

	it('returns false when --only-collections is set but does NOT include settings', () => {
		expect(syncPushWillTouchSettings(['--only-collections', 'permissions'])).toBe(false);
		expect(syncPushWillTouchSettings(['-o', 'collections,fields,relations'])).toBe(false);
	});

	it('returns true when --only-collections explicitly includes settings', () => {
		expect(syncPushWillTouchSettings(['--only-collections', 'settings'])).toBe(true);
		expect(syncPushWillTouchSettings(['-o', 'permissions,settings'])).toBe(true);
		expect(syncPushWillTouchSettings(['--only-collections=settings'])).toBe(true);
	});

	it('returns false when settings is excluded via comma-list', () => {
		expect(syncPushWillTouchSettings(['--exclude-collections', 'permissions,settings'])).toBe(false);
	});

	it('uses only the last repeated collection selector', () => {
		expect(syncPushWillTouchSettings(['-osettings', '-opermissions'])).toBe(false);
		expect(syncPushWillTouchSettings(['-xsettings', '-xpermissions'])).toBe(true);
	});
});

describe('extractDirectusUrlOverride (Codex review v6 P2 fix — honor CLI URL override)', () => {
	it('returns undefined when --directus-url is absent', () => {
		expect(extractDirectusUrlOverride([])).toBeUndefined();
		expect(extractDirectusUrlOverride(['--debug'])).toBeUndefined();
	});

	it('returns the URL when --directus-url is passed', () => {
		expect(extractDirectusUrlOverride(['--directus-url', 'https://other.example.com'])).toBe(
			'https://other.example.com',
		);
		expect(extractDirectusUrlOverride(['-u', 'https://staging.example.com'])).toBe(
			'https://staging.example.com',
		);
		expect(extractDirectusUrlOverride(['--directus-url=https://eq.example.com'])).toBe(
			'https://eq.example.com',
		);
		expect(extractDirectusUrlOverride(['-uhttps://compact.example.com'])).toBe(
			'https://compact.example.com',
		);
		expect(extractDirectusUrlOverride(['-duhttps://cluster.example.com'])).toBe(
			'https://cluster.example.com',
		);
	});

	it('returns the LAST override if specified multiple times (last-wins, matches CLI parser convention)', () => {
		expect(
			extractDirectusUrlOverride([
				'-uhttps://first.example.com',
				'-duhttps://second.example.com',
			]),
		).toBe('https://second.example.com');
	});
});

describe('extractCollectionsPathOverride (Codex review v6 P2 fix — honor CLI path overrides)', () => {
	it('returns undefined when neither --collections-path nor --dump-path is passed', () => {
		expect(extractCollectionsPathOverride([])).toBeUndefined();
		expect(extractCollectionsPathOverride(['--debug'])).toBeUndefined();
	});

	it('returns the explicit --collections-path value when set', () => {
		expect(extractCollectionsPathOverride(['--collections-path', '/abs/coll'])).toBe('/abs/coll');
		expect(extractCollectionsPathOverride(['--collections-path=relative/coll'])).toBe('relative/coll');
	});

	it('derives collections dir from --dump-path when --collections-path is absent', () => {
		expect(extractCollectionsPathOverride(['--dump-path', '/abs/dump'])?.replaceAll('\\', '/')).toBe('/abs/dump/collections');
		expect(extractCollectionsPathOverride(['--dump-path=relative/dump'])?.replaceAll('\\', '/')).toBe('relative/dump/collections');
	});

	it('--collections-path wins over --dump-path when both set', () => {
		expect(
			extractCollectionsPathOverride([
				'--dump-path',
				'/abs/dump',
				'--collections-path',
				'/abs/coll',
			]),
		).toBe('/abs/coll');
	});
});

describe('refuseUnsupportedConfigPathOverride (Codex review v6 P2 fix — fail-closed on --config-path)', () => {
	it('does NOT throw when --config-path is absent', () => {
		expect(() => refuseUnsupportedConfigPathOverride([])).not.toThrow();
		expect(() => refuseUnsupportedConfigPathOverride(['--debug', '-u', 'https://x.com'])).not.toThrow();
	});

	it('throws when --config-path is passed (out of scope for preflight)', () => {
		for (const args of [
			['--config-path', '/some/config.cjs'],
			['--config-path=relative/conf.cjs'],
			['-c/some/config.cjs'],
			['-dc/some/config.cjs'],
		]) {
			expect(() => refuseUnsupportedConfigPathOverride(args)).toThrow(
				/config-path override is not supported/,
			);
		}
	});
});
