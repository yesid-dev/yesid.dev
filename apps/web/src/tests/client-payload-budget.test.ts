import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const REPOSITORY_ROOT = resolve(process.cwd(), '../..');
const CHECKER = resolve(REPOSITORY_ROOT, 'apps/web/scripts/check-client-payload.ts');

const ROOT_KEY = '.svelte-kit/generated/build/client-optimized/nodes/0.js';
const BUDGET_ENV = [
	'ROOT_LAYOUT_ENTRY_BUDGET_GZIP',
	'ROOT_LAYOUT_PAYLOAD_BUDGET_GZIP',
] as const;
const temporaryRoots: string[] = [];

type ManifestRecord = {
	file: string;
	imports?: string[];
	dynamicImports?: string[];
	isDynamicEntry?: boolean;
};

type Manifest = Record<string, ManifestRecord>;

const DEFAULT_FILES: Record<string, string> = {
	'_app/immutable/nodes/0.root.js': 'export const rootLayout = "root-layout-entry";\n',
	'_app/immutable/chunks/shared.js': 'export const shared = "direct-static-import";\n',
	'_app/immutable/chunks/dynamic.js': 'export const dynamic = "ignored-dynamic-import";\n',
	'_app/immutable/chunks/stale.js': 'export const stale = "ignored-unreferenced-output";\n',
};

function defaultManifest(): Manifest {
	return {
		[ROOT_KEY]: {
			file: '_app/immutable/nodes/0.root.js',
			imports: ['_shared.js'],
			dynamicImports: ['_dynamic.js'],
			isDynamicEntry: true,
		},
		'_shared.js': { file: '_app/immutable/chunks/shared.js' },
		'_dynamic.js': { file: '_app/immutable/chunks/dynamic.js', isDynamicEntry: true },
		'_stale.js': { file: '_app/immutable/chunks/stale.js' },
	};
}

function createRoot(): string {
	const root = mkdtempSync(join(tmpdir(), 'yesid-client-payload-'));
	temporaryRoots.push(root);
	return root;
}

function writeBuild(root: string, manifest: Manifest, files = DEFAULT_FILES): void {
	const client = resolve(root, '.svelte-kit/output/client');
	const manifestTarget = resolve(root, '.svelte-kit/output/client/.vite/manifest.json');
	mkdirSync(dirname(manifestTarget), { recursive: true });
	writeFileSync(manifestTarget, JSON.stringify(manifest));
	for (const [path, content] of Object.entries(files)) {
		const target = resolve(client, path);
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, content);
	}
}

function fixture(mutate?: (manifest: Manifest, files: Record<string, string>) => void): string {
	const root = createRoot();
	const manifest = defaultManifest();
	const files = { ...DEFAULT_FILES };
	mutate?.(manifest, files);
	writeBuild(root, manifest, files);
	return root;
}

function runChecker(root: string, overrides: Record<string, string> = {}) {
	const env = { ...process.env };
	for (const name of BUDGET_ENV) delete env[name];
	return spawnSync(process.execPath, [CHECKER], {
		cwd: root,
		encoding: 'utf8',
		env: { ...env, ...overrides },
	});
}

afterEach(() => {
	for (const root of temporaryRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('manifest-backed client payload budgets', () => {
	it('counts the transitive static closure once per output and ignores dynamic or unreferenced files', () => {
		const root = fixture((manifest, files) => {
			manifest[ROOT_KEY]!.imports = ['_shared.js', '_shared-alias.js'];
			manifest['_shared.js']!.imports = ['_root-transitive.js'];
			manifest['_shared-alias.js'] = {
				file: '_app/immutable/chunks/shared.js',
				imports: ['_root-transitive.js'],
			};
			manifest['_root-transitive.js'] = { file: '_app/immutable/chunks/root-transitive.js' };
			files['_app/immutable/chunks/root-transitive.js'] = 'export const rootTransitive = "counted-once";\n';
			files['_app/immutable/chunks/dynamic.js'] = 'x'.repeat(50_000);
			files['_app/immutable/chunks/stale.js'] = 'x'.repeat(50_000);
		});
		const expectedRaw =
			Buffer.byteLength(DEFAULT_FILES['_app/immutable/nodes/0.root.js']!) +
			Buffer.byteLength(DEFAULT_FILES['_app/immutable/chunks/shared.js']!) +
			Buffer.byteLength('export const rootTransitive = "counted-once";\n');

		const result = runChecker(root);

		expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
		expect(result.stderr).toBe('');
		expect(result.stdout).toContain(`root layout payload: 3 files (2 static imports): ${expectedRaw} bytes raw`);
		expect(result.stdout).toContain('OK: client payload budgets pass');
	});

	it.each([
		['ROOT_LAYOUT_ENTRY_BUDGET_GZIP', 'root layout entry'],
		['ROOT_LAYOUT_PAYLOAD_BUDGET_GZIP', 'root layout payload'],
	])('fails when %s is exceeded', (name, metric) => {
		const result = runChecker(fixture(), { [name]: '1' });

		expect(result.status).toBe(1);
		expect(result.stderr).toContain(`FAIL: ${metric}`);
	});

	it('fails closed on missing manifest, missing transitive output, or path escaping client dir', () => {
		expect(runChecker(createRoot()).status).toBe(1);

		const missingOutput = fixture((manifest) => {
			manifest['_shared.js']!.imports = ['_missing.js'];
			manifest['_missing.js'] = { file: '_app/immutable/chunks/missing.js' };
		});
		expect(runChecker(missingOutput).status).toBe(1);

		const escapingOutput = fixture((manifest) => {
			manifest['_shared.js']!.imports = ['_escape.js'];
			manifest['_escape.js'] = { file: '../../../../outside.js' };
		});
		const escapeResult = runChecker(escapingOutput);
		expect(escapeResult.status).toBe(1);
		expect(escapeResult.stderr).toContain('escapes the client directory');
	});
});
