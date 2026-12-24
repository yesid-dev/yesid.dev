// Inspect emitted documents and image bytes without starting a browser or server.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseDocument } from 'htmlparser2';
import { headContract, imageContract, tags, type SitemapEntry } from './page-contracts.ts';

const output = new URL('../.svelte-kit/output/', import.meta.url);
const assetRoots = [new URL('prerendered/pages/', output), new URL('../static/', import.meta.url)];
const xml = await readFile(new URL('prerendered/pages/sitemap.xml', output), 'utf8');
const unescape = (value: string) => value.replaceAll('&amp;', '&');
const entries: SitemapEntry[] = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, row = '']) => ({
	loc: unescape(/<loc>([^<]+)<\/loc>/.exec(row)?.[1] ?? ''),
	alternates: [...row.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map(
		([, lang = '', href = '']) => [lang, unescape(href)] as const,
	),
}));
assert.ok(entries.length > 0, 'The sitemap must contain published pages');

async function documentFor(path: string) {
	const file = path === '/' ? 'index.html' : `${path.slice(1)}.html`;
	const html = await readFile(new URL(`prerendered/pages/${file}`, output), 'utf8');
	return parseDocument(html);
}

for (const entry of entries) {
	const path = new URL(entry.loc).pathname;
	const document = await documentFor(path);
	test(`${path}: document language`, () => {
		const segment = path.split('/')[1] ?? '';
		assert.equal(tags(document, 'html')[0]?.attribs.lang, ['fr', 'es'].includes(segment) ? segment : 'en');
	});
	test(`${path}: page landmarks`, () => {
		assert.equal(tags(document, 'main').length, 1);
		assert.equal(tags(document, 'main')[0]?.attribs.id, 'main');
		assert.equal(tags(document, 'footer').length, 1);
	});
	test(`${path}: head matches sitemap`, () => headContract(document, entry));
	test(`${path}: share image dimensions`, () => imageContract(document, assetRoots));
}
