import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseDocument } from 'htmlparser2';

type HtmlDocument = ReturnType<typeof parseDocument>;
type HtmlNode = HtmlDocument | HtmlDocument['children'][number];
type HtmlElement = Extract<HtmlNode, { attribs: unknown }>;

const isElement = (node: HtmlNode): node is HtmlElement => 'attribs' in node;

export function tags(node: HtmlNode, name: string): HtmlElement[] {
	const children = 'children' in node ? node.children : [];
	return [
		...(isElement(node) && node.name === name ? [node] : []),
		...children.flatMap((child) => tags(child, name)),
	];
}

function text(node: HtmlNode | undefined): string {
	if (!node) return '';
	if (node.type === 'text') return node.data;
	return 'children' in node ? node.children.map(text).join('') : '';
}

function oneTag(document: HtmlNode, name: string, predicate: (node: HtmlElement) => boolean, label: string): HtmlElement {
	const [match, ...rest] = tags(document, name).filter(predicate);
	assert.ok(match && rest.length === 0, `${label}: expected exactly one matching element`);
	return match;
}

function metaContent(document: HtmlNode, name: string, kind: 'name' | 'property' = 'name'): string {
	return oneTag(document, 'meta', (node) => node.attribs[kind] === name, name).attribs.content ?? '';
}

function isImage(bytes: Buffer): boolean {
	if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return true;
	if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return true;
	if (/^GIF8[79]a/.test(bytes.toString('ascii', 0, 6))) return true;
	if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return true;
	if (bytes.toString('ascii', 4, 8) === 'ftyp' && /avif|avis/.test(bytes.toString('ascii', 8, 32))) return true;
	const root = parseDocument(bytes.toString('utf8'), { xmlMode: true }).children.find((node) => node.type === 'tag');
	return Boolean(root && 'name' in root && root.name.split(':').at(-1) === 'svg');
}

async function shareImageBytes(path: string, roots: readonly URL[]): Promise<Buffer> {
	let missing: unknown;
	for (const root of roots) {
		const asset = new URL(path.slice(1), root);
		assert.ok(asset.href.startsWith(root.href), 'Share image stays inside the asset root');
		try {
			return await readFile(asset);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
			missing = error;
		}
	}
	throw missing;
}

export interface SitemapEntry {
	loc: string;
	alternates: readonly (readonly [string, string])[];
}

export function headContract(document: HtmlDocument, entry: SitemapEntry): void {
	const head = tags(document, 'head')[0];
	assert.ok(head, 'The document has a head');
	const content = (name: string, kind?: 'name' | 'property') => metaContent(document, name, kind);
	const title = text(tags(head, 'title')[0]);
	assert.match(title, /\S/);
	assert.ok(title.length <= 70, 'Title fits the share/search limit');
	assert.match(content('description'), /\S/);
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
	const alt = content('og:image:alt', 'property');
	assert.match(alt, /^.+ \| yesid\.$/);
	assert.doesNotMatch(alt, /^yesid\. [|·]/);
	assert.ok(!alt.includes(' | yesid. | yesid.'));
	assert.equal(content('twitter:image:alt'), alt);
}

export async function imageContract(document: HtmlDocument, roots: readonly URL[]): Promise<void> {
	const content = (property: string) => metaContent(document, property, 'property');
	const path = new URL(content('og:image')).pathname;
	const bytes = await shareImageBytes(path, roots);
	assert.ok(isImage(bytes), `${path}: not image bytes`);
	if (!path.startsWith('/og/')) return;
	assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'OG bytes are PNG');
	assert.deepEqual(
		[bytes.readUInt32BE(16), bytes.readUInt32BE(20)],
		[Number(content('og:image:width')), Number(content('og:image:height'))],
		'Emitted PNG dimensions match the rendered metadata',
	);
}
