import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseDocument } from 'htmlparser2';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { headContract, imageContract, tags } from '../../scripts/page-contracts.ts';

const VALID_PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',
	'base64',
);

const rootEntry: { loc: string; alternates: [string, string][] } = {
	loc: 'https://yesid.dev/',
	alternates: [
		['en', 'https://yesid.dev/'],
		['fr', 'https://yesid.dev/fr'],
		['es', 'https://yesid.dev/es'],
	],
};

function validHtml() {
	return `<!doctype html>
<html lang="en">
<head>
	<title>Yesid | Independent software engineer</title>
	<meta name="description" content="Independent software engineering and web delivery.">
	<meta name="robots" content="max-image-preview:large">
	<link rel="canonical" href="https://yesid.dev/">
	<link rel="alternate" hreflang="en" href="https://yesid.dev/">
	<link rel="alternate" hreflang="fr" href="https://yesid.dev/fr">
	<link rel="alternate" hreflang="es" href="https://yesid.dev/es">
	<meta property="og:image" content="https://yesid.dev/og/default.en.png">
	<meta property="og:image:width" content="1">
	<meta property="og:image:height" content="1">
	<meta property="og:image:alt" content="Home | yesid.">
	<meta name="twitter:image:alt" content="Home | yesid.">
	<script type="application/ld+json">{"@graph":[{"@type":"WebPage"}]}</script>
</head>
<body><main id="main"></main><footer></footer></body>
</html>`;
}

describe('page-contracts validator', () => {
	let fixtureDirectory: string;
	let fixtureRoot: URL;

	beforeAll(async () => {
		fixtureDirectory = await mkdtemp(join(tmpdir(), 'yesid-share-images-'));
		fixtureRoot = pathToFileURL(`${fixtureDirectory}/`);
		await writeFile(new URL('cover.png', fixtureRoot), VALID_PNG);
		await writeFile(new URL('broken.png', fixtureRoot), '<html>Not an image</html>');
		await mkdir(new URL('og/', fixtureRoot), { recursive: true });
		await writeFile(new URL('og/default.en.png', fixtureRoot), VALID_PNG);
	});

	afterAll(async () => {
		await rm(fixtureDirectory, { recursive: true, force: true });
	});

	const imageDocument = (path: string) =>
		parseDocument(`<head><meta property="og:image" content="https://yesid.dev${path}"></head>`);

	it('accepts valid share image bytes and rejects missing or non-image files', async () => {
		await expect(imageContract(imageDocument('/cover.png'), [fixtureRoot])).resolves.toBeUndefined();
		await expect(imageContract(imageDocument('/missing.png'), [fixtureRoot])).rejects.toMatchObject({
			code: 'ENOENT',
		});
		await expect(imageContract(imageDocument('/broken.png'), [fixtureRoot])).rejects.toThrow(/not image bytes/);
	});

	it('accepts a valid head and rejects duplicated tags in head or body', () => {
		const valid = parseDocument(validHtml());
		expect(() => headContract(valid, rootEntry)).not.toThrow();

		const duplicateInHead = parseDocument(validHtml());
		tags(duplicateInHead, 'head')[0]!.children.push(
			...parseDocument('<link rel="canonical" href="https://yesid.dev/conflicting">').children,
		);
		expect(() => headContract(duplicateInHead, rootEntry)).toThrow(/exactly one/);

		const duplicateInBody = parseDocument(validHtml());
		tags(duplicateInBody, 'body')[0]!.children.push(
			...parseDocument('<link rel="canonical" href="https://yesid.dev/conflicting">').children,
		);
		expect(() => headContract(duplicateInBody, rootEntry)).toThrow(/exactly one/);
	});
});
