import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'overrides', 'resolutions'];
const RELEASE = /^https:\/\/github\.com\/yesid-dev\/yesid\.design\/releases\/download\/v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))\/yesid-([a-z0-9._-]+)-\1\.tgz$/;
const REHEARSAL = 'The PR may rehearse on a release candidate but can merge only after switching to the stable release.';
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Audit repository-relative manifest paths mapped to JSON text; returns diagnostics. */
export function checkManifests(manifests: Record<string, string>): string[] {
	const failures: string[] = [];
	const versions = new Map<string, string[]>();
	const fail = (message: string) => failures.push(`${message}. ${REHEARSAL}`);

	for (const [file, text] of Object.entries(manifests)) {
		let manifest: Record<string, unknown>;
		try {
			const parsed: unknown = JSON.parse(text);
			if (!isObject(parsed)) throw new Error('expected a manifest object');
			manifest = parsed;
		} catch (error) {
			fail(`${file}: cannot parse manifest: ${(error as Error).message}`);
			continue;
		}
		for (const field of FIELDS) {
			const group = manifest[field];
			if (!isObject(group)) continue;
			for (const [key, value] of Object.entries(group)) {
				const isDesignKey = key.startsWith('@yesid/');
				const isDesignValue = typeof value === 'string' && (value.includes('yesid.design/releases/download/') || /^npm:@yesid\//.test(value));
				if (!isDesignKey && !isDesignValue) continue;
				const location = `${file}: ${field}[${JSON.stringify(key)}]=${JSON.stringify(value)}`;
				const match = typeof value === 'string' ? RELEASE.exec(value) : null;
				const version = match?.[1];
				if (!match || !version || (isDesignKey && `@yesid/${match[2]}` !== key)) {
					fail(`${location}: expected an exact stable yesid.design release tarball URL matching the package`);
					continue;
				}
				versions.set(version, [...(versions.get(version) ?? []), location]);
			}
		}
	}
	if (versions.size > 1) {
		fail(`Design releases must use one stable version in lockstep:\n${[...versions.values()].flat().join('\n')}`);
	}
	return failures;
}

/** Audit all tracked package.json files in a Git repository. */
export function checkRepository(root = process.cwd()): string[] {
	try {
		const repoRoot = resolve(root);
		const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
			.split('\0')
			.filter((file) => file && file.split('/').at(-1) === 'package.json');
		const manifests = Object.fromEntries(tracked.map((file) => [file, readFileSync(resolve(repoRoot, file), 'utf8')]));
		return checkManifests(manifests);
	} catch (error) {
		return [`Cannot discover or read tracked manifests: ${(error as Error).message}. ${REHEARSAL}`];
	}
}

if (import.meta.main) {
	const errors = checkRepository(process.argv[2]);
	process.stdout.write(errors.length ? `${errors.join('\n')}\n` : 'Design dependencies use one exact stable release\n');
	process.exitCode = errors.length ? 1 : 0;
}
