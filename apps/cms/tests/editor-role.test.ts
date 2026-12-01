import { describe, expect, it } from 'bun:test';
import roles from '../directus/collections/roles.json';
import policies from '../directus/collections/policies.json';
import permissions from '../directus/collections/permissions.json';
import presets from '../directus/collections/presets.json';
import settings from '../directus/collections/settings.json';

type Policy = {
	name: string;
	admin_access: boolean;
	app_access: boolean;
	roles: Array<{ role: string | null }>;
	_syncId: string;
};
type Perm = {
	collection: string;
	action: string;
	policy: string;
	permissions?: unknown;
	fields?: string[];
	_syncId?: string;
};

const ASSET_REGISTRY_COLLECTIONS = [
	'asset_records',
	'asset_records_translations',
	'asset_versions',
	'asset_usages',
	'asset_releases',
] as const;

const EXPECTED_HUMAN_EDITOR_ASSET_GRANTS: ReadonlyArray<[string, string, boolean]> = [
	['asset_records', 'create', false],
	['asset_records', 'read', false],
	['asset_records', 'update', true],
	['asset_records_translations', 'create', false],
	['asset_records_translations', 'read', false],
	['asset_records_translations', 'update', true],
	['asset_releases', 'read', false],
	['asset_usages', 'read', false],
	['asset_versions', 'create', false],
	['asset_versions', 'read', false],
	['asset_versions', 'update', true],
];

const EXPECTED_ASSET_BOOKMARKS: ReadonlyArray<[string, string]> = [
	['asset_records', 'By owner'],
	['asset_records', 'Code-owned'],
	['asset_records', 'Live'],
	['asset_records', 'Needs attention'],
	['asset_records', 'OG assets'],
	['asset_records', 'Superseded'],
	['asset_records', 'Unused or orphaned'],
	['asset_releases', 'Failed'],
	['asset_releases', 'Rollbacks'],
	['asset_versions', 'Ready to promote'],
];

const IMPACT_PROOF_PERMISSION_IDS = [
	'he-services-impact-proof-read',
	'he-services-impact-proof-update',
];

describe('Editor role wiring', () => {
	it('Editor role exists', () => {
		expect(
			(roles as Array<{ name: string; _syncId: string }>).find((r) => r.name === 'Editor')
				?._syncId,
		).toBe('_sync_editor_role');
	});

	it('Human Editor policy is scoped (admin off, app on) and attached to the Editor role', () => {
		const he = (policies as Policy[]).find((p) => p._syncId === '_sync_human_editor_policy')!;
		expect(he.admin_access).toBe(false);
		expect(he.app_access).toBe(true);
		expect(he.roles.map((r) => r.role)).toContain('_sync_editor_role');
	});

	it('Human Editor policy carries directus_files create/read/update and directus_folders read', () => {
		const filePerms = (permissions as Perm[]).filter(
			(p) => p.policy === '_sync_human_editor_policy' && p.collection === 'directus_files',
		);
		expect(filePerms.map((p) => p.action).sort()).toEqual(['create', 'read', 'update']);
		const folderPerms = (permissions as Perm[]).filter(
			(p) => p.policy === '_sync_human_editor_policy' && p.collection === 'directus_folders',
		);
		expect(folderPerms.map((p) => p.action)).toEqual(['read']);
	});

	it('module_bar disables visual and users, keeps content/files/insights/deployments/settings', () => {
		const bar = (settings as Array<{ module_bar: Array<{ id: string; enabled: boolean }> }>)[0]!
			.module_bar;
		const byId = Object.fromEntries(bar.map((m) => [m.id, m.enabled]));
		expect(byId.visual).toBe(false);
		expect(byId.users).toBe(false);
		for (const id of ['content', 'files', 'insights', 'deployments', 'settings']) {
			expect(byId[id]).toBe(true);
		}
	});

	it('retains the 11 live Human Editor asset-registry grants with row-filtered updates only', () => {
		const byKey = (a: readonly [string, string, boolean], b: readonly [string, string, boolean]) =>
			a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1;
		const actual = (permissions as Perm[])
			.filter((row) => (ASSET_REGISTRY_COLLECTIONS as readonly string[]).includes(row.collection))
			.map((row) => [
				row.collection,
				row.action,
				row.permissions !== null && row.permissions !== undefined,
			] as const)
			.sort(byKey);

		for (const row of (permissions as Perm[]).filter((r) =>
			(ASSET_REGISTRY_COLLECTIONS as readonly string[]).includes(r.collection),
		)) {
			expect(row.policy).toBe('_sync_human_editor_policy');
			expect(Array.isArray(row.fields) && row.fields.length > 0).toBe(true);
		}
		expect(actual).toEqual([...EXPECTED_HUMAN_EDITOR_ASSET_GRANTS].sort(byKey));
	});

	it('retains the 10 role-scoped asset-registry editor bookmarks without per-user fields', () => {
		const managedRows = (
			presets as Array<{
				_syncId: string;
				role: string | null;
				user?: unknown;
				collection: string;
				bookmark: string | null;
			}>
		).filter((row) => (ASSET_REGISTRY_COLLECTIONS as readonly string[]).includes(row.collection));

		for (const row of managedRows) {
			expect(Object.hasOwn(row, 'user'), row.bookmark ?? row.collection).toBe(false);
			expect(row.role).toBe('_sync_editor_role');
		}
		const actual = managedRows
			.map((row) => [row.collection, row.bookmark ?? ''] as const)
			.sort((a, b) => `${a[0]}\0${a[1]}`.localeCompare(`${b[0]}\0${b[1]}`));
		expect(actual).toEqual([...EXPECTED_ASSET_BOOKMARKS]);
	});

	it('gives every permission and preset a distinct, non-empty sync identity', () => {
		for (const rows of [permissions, presets] as Array<Array<{ _syncId?: unknown }>>) {
			const ids = rows.map((row) => row._syncId);
			expect(ids.every((value) => typeof value === 'string' && value.length > 0)).toBe(true);
			expect(new Set(ids).size).toBe(ids.length);
		}
	});

	it('grants read and update on the two service impact proof fields for Human Editor', () => {
		const rows = permissions.filter((row) => IMPACT_PROOF_PERMISSION_IDS.includes(row._syncId));
		expect(rows).toEqual(
			['read', 'update'].map((action) => ({
				collection: 'services',
				action,
				permissions: {},
				validation: null,
				presets: null,
				fields: ['impact_metric_source_url', 'impact_metric_as_of'],
				policy: '_sync_human_editor_policy',
				_syncId: `he-services-impact-proof-${action}`,
			})),
		);
	});
});
