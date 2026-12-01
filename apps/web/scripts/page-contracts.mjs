import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseDocument } from 'htmlparser2';

/**
 * @param {any} node
 * @param {string} name
 * @returns {any[]}
 */
export function tags(node, name) {
	return [
		...(node.name === name ? [node] : []),
		...(node.children ?? []).flatMap((/** @type {any} */ child) => tags(child, name)),
	];
}

/**
 * @param {any} node
 * @returns {string}
 */
export function text(node) {
	return node?.type === 'text' ? node.data : (node?.children ?? []).map(text).join('');
}

/**
 * @param {any} document
 * @param {string} name
 * @param {(node: any) => boolean} predicate
 * @param {string} label
 * @returns {any}
 */
export function oneTag(document, name, predicate, label) {
	const matches = tags(document, name).filter(predicate);
	assert.equal(matches.length, 1, `${label}: expected exactly one matching element`);
	return matches[0];
}

/**
 * @param {any} document
 * @param {string} name
 * @param {string} [kind]
 * @returns {string | undefined}
 */
export function metaContent(document, name, kind = 'name') {
	return oneTag(document, 'meta', (node) => node.attribs[kind] === name, name).attribs.content;
}

/**
 * @param {Buffer} bytes
 * @returns {boolean}
 */
export function imageBytes(bytes) {
	if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return true;
	if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return true;
	if (/^GIF8[79]a/.test(bytes.toString('ascii', 0, 6))) return true;
	if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return true;
	if (bytes.toString('ascii', 4, 8) === 'ftyp' && /avif|avis/.test(bytes.toString('ascii', 8, 32))) return true;
	const root = parseDocument(bytes.toString('utf8'), { xmlMode: true }).children.find((node) => node.type === 'tag');
	return Boolean(root && 'name' in root && root.name.split(':').at(-1) === 'svg');
}

/**
 * @param {string} path
 * @param {URL[]} roots
 * @returns {Promise<Buffer>}
 */
export async function shareImageBytes(path, roots) {
	let missing;
	for (const root of roots) {
		const asset = new URL(path.slice(1), root);
		assert.ok(asset.href.startsWith(root.href), 'Share image stays inside the asset root');
		try {
			return await readFile(asset);
		} catch (/** @type {any} */ error) {
			if (error.code !== 'ENOENT') throw error;
			missing = error;
		}
	}
	throw missing;
}

/**
 * @param {any} document
 * @param {{ loc: string; alternates: [string, string][] }} entry
 */
export function headContract(document, entry) {
	const head = tags(document, 'head')[0];
	const content = (/** @type {string} */ name, kind = 'name') => metaContent(document, name, kind);
	const title = text(tags(head, 'title')[0]);
	assert.match(title, /\S/);
	assert.ok(title.length <= 70, 'Title fits the share/search limit');
	assert.match(content('description') ?? '', /\S/);
	assert.equal(content('robots'), 'max-image-preview:large');
	assert.equal(oneTag(document, 'link', (link) => link.attribs.rel === 'canonical', 'canonical').attribs.href, entry.loc);
	const actual = tags(document, 'link')
		.filter((link) => link.attribs.rel === 'alternate' && link.attribs.hreflang)
		.map((link) => [link.attribs.hreflang, link.attribs.href]);
	if (entry.alternates.length > 1) assert.deepEqual(actual, entry.alternates);
	else assert.ok(actual.every(([, href]) => href === entry.loc));
	const graph = JSON.parse(text(oneTag(document, 'script', (node) => node.attribs.type === 'application/ld+json', 'JSON-LD')))['@graph'];
	assert.ok(graph.length > 0);
	for (const node of graph) assert.equal(typeof node['@type'], 'string');
	const alt = content('og:image:alt', 'property') ?? '';
	assert.match(alt, /^.+ \| yesid\.$/);
	assert.doesNotMatch(alt, /^yesid\. [|·]/);
	assert.ok(!alt.includes(' | yesid. | yesid.'));
	assert.equal(content('twitter:image:alt'), alt);
}

/**
 * @param {any} document
 * @param {URL[]} roots
 */
export async function imageContract(document, roots) {
	const content = (/** @type {string} */ property) => metaContent(document, property, 'property');
	const path = new URL(content('og:image') ?? '').pathname;
	const bytes = await shareImageBytes(path, roots);
	assert.ok(imageBytes(bytes), `${path}: not image bytes`);
	if (!path.startsWith('/og/')) return;
	assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'OG bytes are PNG');
	assert.deepEqual(
		[bytes.readUInt32BE(16), bytes.readUInt32BE(20)],
		[Number(content('og:image:width')), Number(content('og:image:height'))],
		'Emitted PNG dimensions match the rendered metadata',
	);
}
