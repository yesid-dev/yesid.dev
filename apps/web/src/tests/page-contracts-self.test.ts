import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseDocument } from 'htmlparser2';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { headContract, imageContract, tags } from '../../scripts/page-contracts.mjs';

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

describe('page-contracts validator self-tests', () => {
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

	it('accepts a valid mirrored share image', async () => {
		await expect(imageContract(imageDocument('/cover.png'), [fixtureRoot])).resolves.toBeUndefined();
	});

	it('rejects a missing mirrored share image', async () => {
		await expect(imageContract(imageDocument('/missing-image.png'), [fixtureRoot])).rejects.toMatchObject({
			code: 'ENOENT',
		});
	});

	it('rejects non-image bytes in a mirrored share image', async () => {
		await expect(imageContract(imageDocument('/broken.png'), [fixtureRoot])).rejects.toThrow(/not image bytes/);
	});

	const duplicateHeadValues: [string, string][] = [
		['canonical', '<link rel="canonical" href="https://yesid.dev/conflicting">'],
		['description', '<meta name="description" content="Conflicting description">'],
		['robots', '<meta name="robots" content="noindex">'],
		['OG image alt', '<meta property="og:image:alt" content="Conflicting image">'],
		['Twitter image alt', '<meta name="twitter:image:alt" content="Conflicting image">'],
		['JSON-LD', '<script type="application/ld+json">{"@graph":[]}</script>'],
		['OG image', '<meta property="og:image" content="https://yesid.dev/missing-image.png">'],
		['OG width', '<meta property="og:image:width" content="13">'],
		['OG height', '<meta property="og:image:height" content="13">'],
	];

	it.each(duplicateHeadValues)('fails when %s is duplicated in head', async (_name, markup) => {
		const document = parseDocument(validHtml());
		tags(document, 'head')[0].children.push(...parseDocument(markup).children);
		await expect(async () => {
			headContract(document, rootEntry);
			await imageContract(document, [fixtureRoot]);
		}).rejects.toThrow(/exactly one/);
	});

	it('fails when a conflicting canonical appears in the body', () => {
		const document = parseDocument(validHtml());
		tags(document, 'body')[0].children.push(
			...parseDocument('<link rel="canonical" href="https://yesid.dev/conflicting">').children,
		);
		expect(() => headContract(document, rootEntry)).toThrow(/exactly one/);
	});
});
