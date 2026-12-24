import { describe, expect, it } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CMS_ROOT = resolve(import.meta.dir, '..');
const FETCHERS_DIR = join(CMS_ROOT, 'scripts', 'lib', 'fetchers');
const SNAPSHOT_DIR = join(CMS_ROOT, 'directus', 'snapshot');

function fetcherSources(): { name: string; source: string }[] {
	return readdirSync(FETCHERS_DIR)
		.filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
		.map((f) => ({ name: f, source: readFileSync(join(FETCHERS_DIR, f), 'utf8') }));
}

function extractAll(source: string, re: RegExp): string[] {
	return [...source.matchAll(re)].map((m) => m[1]!);
}

describe('fetcher collection literals exist in the snapshot', () => {
	const literals = new Set<string>();
	for (const { source } of fetcherSources()) {
		for (const c of extractAll(source, /readItems\('([a-z0-9_]+)'/g)) literals.add(c);
		for (const c of extractAll(source, /readSingleton\('([a-z0-9_]+)'/g)) literals.add(c);
	}

	it('finds the expected scale of collections', () => {
		expect(literals.size).toBeGreaterThanOrEqual(10);
	});

	it('has a snapshot collection file for every collection a fetcher reads', () => {
		const collectionsDir = join(SNAPSHOT_DIR, 'collections');
		const missing = [...literals].filter((c) => !existsSync(join(collectionsDir, `${c}.json`)));
		expect(missing).toEqual([]);
	});
});

describe('editor forms', () => {
	type Field = {
		collection: string;
		field: string;
		meta: {
			group: string | null;
			interface: string | null;
			special: string[] | null;
			options: { template?: string } | null;
			display_options: { template?: string } | null;
		};
	};
	const fieldsDir = join(SNAPSHOT_DIR, 'fields');
	const fields = readdirSync(fieldsDir).flatMap((collection) =>
		readdirSync(join(fieldsDir, collection)).map(
			(file) => JSON.parse(readFileSync(join(fieldsDir, collection, file), 'utf8')) as Field,
		),
	);

	it('show no empty group', () => {
		const filled = new Set(fields.map(({ collection, meta }) => `${collection}.${meta.group}`));
		const empty = fields
			.filter(({ meta }) => meta.special?.includes('group'))
			.map(({ collection, field }) => `${collection}.${field}`)
			.filter((name) => !filled.has(name));
		expect(empty).toEqual([]);
	});

	it('preview translations with a field that exists', () => {
		const names = new Set(fields.map(({ collection, field }) => `${collection}.${field}`));
		const missing = fields
			.filter(({ meta }) => meta.interface === 'translations')
			.flatMap(({ collection, meta }) =>
				[meta.options?.template, meta.display_options?.template]
					.flatMap((template) => [...(template ?? '').matchAll(/\{\{\s*(\w+)\s*\}\}/g)])
					.map((match) => `${collection}_translations.${match[1]}`),
			)
			.filter((name) => !names.has(name));
		expect(missing).toEqual([]);
	});
});

describe('published blog snapshot contracts', () => {
	type Permission = {
		policy: string;
		collection: string;
		action: string;
		fields: string[];
		validation: unknown;
		_syncId: string;
	};
	const readPermissions = () =>
		JSON.parse(
			readFileSync(join(CMS_ROOT, 'directus/collections/permissions.json'), 'utf8'),
		) as Permission[];
	const snapshotField = (path: string) =>
		JSON.parse(readFileSync(join(SNAPSHOT_DIR, 'fields', path), 'utf8'));

	it('keeps each language slug required, kebab-case and unique', () => {
		const field = snapshotField('blog_posts_translations/slug.json');
		expect(field.meta.required).toBe(true);
		expect(JSON.stringify(field.meta.validation)).toContain('^[a-z0-9]+(-[a-z0-9]+)*$');
		expect(field.schema).toMatchObject({ is_nullable: false, is_unique: true });
	});

	it('defaults Show on site to off on every translated listing type', () => {
		for (const collection of [
			'blog_posts_translations',
			'projects_translations',
			'services_translations',
		]) {
			const field = snapshotField(`${collection}/show_on_site.json`);
			expect(field.type, collection).toBe('boolean');
			expect(field.schema, collection).toMatchObject({
				default_value: false,
				is_nullable: false,
			});
		}
	});

	it('keeps blog text out of the anonymous read: Public gets no blog_posts_translations row', () => {
		const permissions = readPermissions();
		const publicRead = permissions.find(
			(row) => row._syncId === '_sync_perm_blog_posts_public_read',
		);
		expect(publicRead).toBeDefined();
		expect(publicRead!.fields).not.toContain('translation_key');
		expect(
			permissions.filter(
				(row) =>
					row.collection === 'blog_posts_translations' && row.policy === publicRead!.policy,
			),
		).toEqual([]);
	});

	it('lets the Build Bot read every blog language used by the build-time exporter', () => {
		const policies = JSON.parse(
			readFileSync(join(CMS_ROOT, 'directus/collections/policies.json'), 'utf8'),
		) as Array<{ _syncId: string; name: string }>;
		const buildBot = policies.find((row) => row.name.startsWith('Build Bot'));
		expect(buildBot).toBeDefined();
		const read = readPermissions().find(
			(row) =>
				row.policy === buildBot!._syncId &&
				row.collection === 'blog_posts_translations' &&
				row.action === 'read',
		);
		expect(read?.fields).toEqual(['*']);
	});

	it('stops the AI Editor from switching a blog language on', () => {
		const ai = readPermissions().filter(
			(row) =>
				row.policy === '_sync_ai_editor_policy' &&
				row.collection === 'blog_posts_translations',
		);
		expect(ai.map((row) => row.action).sort()).toEqual(['create', 'read', 'update']);
		for (const row of ai.filter((row) => row.action !== 'read')) {
			expect(row.validation, row.action).toEqual({
				_and: [{ show_on_site: { _neq: true } }],
			});
		}
	});
});

describe('permissions', () => {
	it('grant access only to collections that exist', () => {
		const permissions = JSON.parse(readFileSync(join(CMS_ROOT, 'directus/collections/permissions.json'), 'utf8')) as Array<{ collection: string }>;
		const missing = [...new Set(permissions.map((row) => row.collection))].filter(
			(collection) => !collection.startsWith('directus_') && !existsSync(join(SNAPSHOT_DIR, 'collections', `${collection}.json`)),
		);
		expect(missing).toEqual([]);
	});
});
