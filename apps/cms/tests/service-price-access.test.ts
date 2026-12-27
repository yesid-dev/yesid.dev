// Guards who may see and change prices: hidden ones stay private, and only a person puts one on the site.
import { describe, expect, it } from 'bun:test';
import policies from '../directus/collections/policies.json';
import permissions from '../directus/collections/permissions.json';

const COLLECTIONS = ['services_prices', 'services_prices_translations'];
const grants = permissions.filter((row) => COLLECTIONS.includes(row.collection));
const buildBot = policies.find((row) => row.name.startsWith('Build Bot'))!._syncId;

describe('service price access', () => {
	it('gives the public nothing', () => {
		expect(grants.filter((row) => row.policy === '_sync_default_public_policy')).toEqual([]);
	});

	it('lets the build read the prices on the site and nothing more', () => {
		const build = grants.filter((row) => row.policy === buildBot);
		expect<unknown>(build.map(({ collection, action, permissions: rows }) => ({ collection, action, rows }))).toEqual([
			{ collection: 'services_prices', action: 'read', rows: { _and: [{ visible: { _eq: true } }] } },
			{
				collection: 'services_prices_translations',
				action: 'read',
				rows: { _and: [{ services_prices_id: { visible: { _eq: true } } }] },
			},
		]);
	});

	it('lets the AI Editor prepare a price, but never publish, change or delete one that is on the site', () => {
		const ai = grants.filter((row) => row.policy === '_sync_ai_editor_policy');
		const grant = (collection: string, action: string) =>
			ai.find((row) => row.collection === collection && row.action === action);
		const hidden = { _and: [{ visible: { _neq: true } }] };
		expect(ai.map((row) => row.action)).not.toContain('delete');
		expect<unknown>(grant('services_prices', 'create')?.validation).toEqual(hidden);
		expect<unknown>(grant('services_prices', 'update')?.validation).toEqual(hidden);
		expect<unknown>(grant('services_prices', 'update')?.permissions).toEqual(hidden);
		expect<unknown>(grant('services_prices_translations', 'update')?.permissions).toEqual({
			_and: [{ services_prices_id: { visible: { _neq: true } } }],
		});
	});
});
