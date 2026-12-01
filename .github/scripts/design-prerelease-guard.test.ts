import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { checkManifests, checkRepository } from './design-prerelease-guard.mjs';

const stable = (pkg: string, version = '0.71.0') =>
	`https://github.com/yesid-dev/yesid.design/releases/download/v${version}/yesid-${pkg}-${version}.tgz`;

describe('design prerelease guard', () => {
	test('passes when all tracked manifests pin one exact stable release', () => {
		const errors = checkManifests({
			'package.json': JSON.stringify({ devDependencies: { '@yesid/config': stable('config') } }),
			'apps/web/package.json': JSON.stringify({
				dependencies: { '@yesid/ui': stable('ui'), '@yesid/tokens': stable('tokens'), svelte: '^5.0.0' },
			}),
		});
		expect(errors).toEqual([]);
	});

	test.each([
		['prerelease tag', { '@yesid/ui': 'https://github.com/yesid-dev/yesid.design/releases/download/v0.71.0-rc.1/yesid-ui-0.71.0-rc.1.tgz' }],
		['semver range', { '@yesid/ui': '^0.71.0' }],
		['floating dist-tag', { '@yesid/ui': 'latest' }],
		['npm alias', { ui: 'npm:@yesid/ui@0.71.0' }],
		['package name mismatch', { '@yesid/ui': stable('tokens') }],
		['version mismatch in URL', { '@yesid/ui': 'https://github.com/yesid-dev/yesid.design/releases/download/v0.71.0/yesid-ui-0.70.0.tgz' }],
		['non-string value', { '@yesid/ui': { version: '0.71.0' } }],
	])('rejects %s', (_label, dependencies) => {
		const errors = checkManifests({ 'apps/web/package.json': JSON.stringify({ dependencies }) });
		expect(errors.length).toBeGreaterThan(0);
	});

	test('rejects lockstep version drift across manifests and malformed JSON', () => {
		expect(
			checkManifests({
				'package.json': JSON.stringify({ devDependencies: { '@yesid/config': stable('config', '0.71.0') } }),
				'apps/web/package.json': JSON.stringify({ dependencies: { '@yesid/ui': stable('ui', '0.70.3') } }),
			}).join('\n'),
		).toContain('lockstep');
		expect(checkManifests({ 'package.json': '{broken' }).join('\n')).toContain('cannot parse manifest');
	});

	test('audits tracked manifests in the current repo and rejects a prerelease in a temp repo', () => {
		expect(checkRepository(resolve(import.meta.dir, '..', '..'))).toEqual([]);
		const root = mkdtempSync(join(tmpdir(), 'design-guard-'));
		try {
			execFileSync('git', ['init', '--quiet'], { cwd: root });
			writeFileSync(
				join(root, 'package.json'),
				JSON.stringify({ dependencies: { '@yesid/ui': 'https://github.com/yesid-dev/yesid.design/releases/download/v0.72.0-rc.1/yesid-ui-0.72.0-rc.1.tgz' } }),
			);
			execFileSync('git', ['add', 'package.json'], { cwd: root });
			expect(checkRepository(root).length).toBe(1);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
