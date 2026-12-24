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
