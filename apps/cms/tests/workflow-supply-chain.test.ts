import { expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const repoRoot = join(import.meta.dir, '..', '..', '..');
const PINNED_SHA_ACTION = /^[^@\s]+@[0-9a-f]{40}$/i;

function actionFiles(): string[] {
	const workflows = readdirSync(join(repoRoot, '.github', 'workflows'))
		.filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
		.map((name) => join(repoRoot, '.github', 'workflows', name));
	const actionsRoot = join(repoRoot, '.github', 'actions');
	const actions: string[] = [];
	const visit = (directory: string): void => {
		for (const name of readdirSync(directory)) {
			const path = join(directory, name);
			if (statSync(path).isDirectory()) visit(path);
			else if (name === 'action.yml' || name === 'action.yaml') actions.push(path);
		}
	};
	visit(actionsRoot);
	return [...workflows, ...actions].sort();
}

test('every external action is pinned to a 40-character commit SHA', () => {
	let checked = 0;

	for (const path of actionFiles()) {
		for (const line of readFileSync(path, 'utf8').split('\n')) {
			const stripped = line.trim().replace(/^-\s*/, '');
			if (!stripped.startsWith('uses: ')) continue;
			const sourceRef = stripped.slice('uses: '.length).split(' # ', 1)[0]!.trim();
			if (sourceRef.startsWith('./')) continue;
			expect(
				sourceRef,
				`${relative(repoRoot, path)} external action must pin a 40-character SHA`,
			).toMatch(PINNED_SHA_ACTION);
			checked += 1;
		}
	}

	expect(checked).toBeGreaterThan(0);
});

test('secret scan verifies the gitleaks archive before extraction', () => {
	const workflow = readFileSync(
		join(repoRoot, '.github', 'workflows', 'secret-scan.yml'),
		'utf8',
	);
	const installStart = workflow.indexOf('      - name: Install gitleaks\n');
	const installEnd = workflow.indexOf('\n      - name: Scan ', installStart);
	const install = workflow.slice(installStart, installEnd);
	const download = 'curl -sSfL "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz" -o /tmp/gitleaks.tar.gz';
	const checksum = 'echo "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb  /tmp/gitleaks.tar.gz" | sha256sum -c -';
	const extract = 'tar -xzf /tmp/gitleaks.tar.gz -C /tmp gitleaks';

	expect(installStart).toBeGreaterThan(-1);
	expect(installEnd).toBeGreaterThan(installStart);
	expect(install).toContain(download);
	expect(install).toContain(checksum);
	expect(install).toContain(extract);
	expect(install.indexOf(download)).toBeLessThan(install.indexOf(checksum));
	expect(install.indexOf(checksum)).toBeLessThan(install.indexOf(extract));
});
