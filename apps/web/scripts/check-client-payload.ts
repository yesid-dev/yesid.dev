import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const CLIENT_DIR = resolve('.svelte-kit/output/client');
const MANIFEST_PATH = resolve(CLIENT_DIR, '.vite/manifest.json');
const MANIFEST_DISPLAY_PATH = '.svelte-kit/output/client/.vite/manifest.json';
const ROOT_KEY = '.svelte-kit/generated/build/client-optimized/nodes/0.js';

interface ManifestRecord {
	file: string;
	imports?: string[];
}

function fail(message: string): never {
	console.error(`FAIL: ${message}`);
	process.exit(1);
}

function budget(name: string, fallback: number): number {
	const value = process.env[name];
	if (value === undefined) return fallback;
	const parsed = Number(value);
	if (value.trim() === '' || !Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
		fail(`${name} must be a finite positive integer`);
	}
	return parsed;
}

const budgets = {
	rootEntry: budget('ROOT_LAYOUT_ENTRY_BUDGET_GZIP', 30_000),
	rootPayload: budget('ROOT_LAYOUT_PAYLOAD_BUDGET_GZIP', 180_000),
};

function readManifest(): Record<string, unknown> {
	let source: string;
	try {
		source = readFileSync(MANIFEST_PATH, 'utf8');
	} catch {
		fail(`cannot read ${MANIFEST_DISPLAY_PATH}`);
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(source);
	} catch {
		fail('malformed client manifest JSON');
	}
	if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
		fail('client manifest must be a JSON object');
	}
	return parsed as Record<string, unknown>;
}

const manifest = readManifest();

/** One manifest record with an output file and valid static imports. */
function manifestRecord(key: string, label: string): ManifestRecord {
	const record = manifest[key];
	if (record === undefined) fail(`missing manifest record for ${label}: ${key}`);
	if (record === null || typeof record !== 'object' || Array.isArray(record)) {
		fail(`invalid manifest record for ${label}: ${key}`);
	}
	const { file, imports } = record as Partial<ManifestRecord>;
	if (typeof file !== 'string' || file.length === 0) fail(`invalid output for ${label}: ${key}`);
	if (
		imports !== undefined &&
		(!Array.isArray(imports) || imports.some((name) => typeof name !== 'string' || name.length === 0))
	) {
		fail(`invalid static imports for manifest record: ${key}`);
	}
	return { file, imports };
}

function outputPath(file: string, label: string): string {
	if (!file.endsWith('.js')) fail(`${label} manifest output is not JavaScript: ${file}`);
	const path = resolve(CLIENT_DIR, file);
	const fromClient = relative(CLIENT_DIR, path);
	if (fromClient.startsWith('..') || isAbsolute(fromClient)) {
		fail(`${label} output escapes the client directory`);
	}
	return path;
}

function readOutput(file: string, label: string): Buffer {
	const path = outputPath(file, label);
	try {
		return readFileSync(path);
	} catch {
		fail(`cannot read ${label} output: ${file}`);
	}
}

/** The bytes of every output that the entry loads through static imports, once each. */
function staticClosure(entryKey: string, entryLabel: string): Map<string, Buffer> {
	const outputs = new Map<string, Buffer>();
	const seen = new Set<string>();
	const pending = [entryKey];
	for (let key = pending.pop(); key !== undefined; key = pending.pop()) {
		if (seen.has(key)) continue;
		seen.add(key);
		const label = key === entryKey ? entryLabel : 'static import';
		const { file, imports = [] } = manifestRecord(key, label);
		if (!outputs.has(file)) outputs.set(file, readOutput(file, label));
		pending.push(...imports);
	}
	return outputs;
}

function measure(contents: Iterable<Buffer>): { raw: number; gzip: number } {
	const total = { raw: 0, gzip: 0 };
	for (const content of contents) {
		total.raw += content.length;
		total.gzip += gzipSync(content).length;
	}
	return total;
}

const root = manifestRecord(ROOT_KEY, 'root layout');
const outputs = staticClosure(ROOT_KEY, 'root layout');
const rootEntry = measure([readOutput(root.file, 'root layout')]);
const payload = measure(outputs.values());
const rootImportCount = outputs.size - 1;

console.log(
	`root layout entry: ${root.file}: ${rootEntry.raw} bytes raw, ${rootEntry.gzip} bytes gzip (budget ${budgets.rootEntry})`,
);
console.log(
	`root layout payload: ${outputs.size} files (${rootImportCount} static ${rootImportCount === 1 ? 'import' : 'imports'}): ${payload.raw} bytes raw, ${payload.gzip} bytes gzip (budget ${budgets.rootPayload})`,
);

if (rootEntry.gzip > budgets.rootEntry) {
	fail(
		`root layout entry ${rootEntry.gzip} bytes gzip > budget ${budgets.rootEntry} bytes gzip`,
	);
}
if (payload.gzip > budgets.rootPayload) {
	fail(`root layout payload ${payload.gzip} bytes gzip > budget ${budgets.rootPayload} bytes gzip`);
}

console.log('OK: client payload budgets pass');
