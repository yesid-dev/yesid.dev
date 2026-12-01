import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { ProjectSectionSchema, sanitizeTableCell, type BlockEditorDoc } from '@repo/shared';
import { parseDocument } from 'htmlparser2';
import { blockExternalRequests } from './_support/helpers';
import { tokenColor } from './_support/token-color';

test.use({ storageState: { cookies: [], origins: [] } });

const require = createRequire(import.meta.url);
const kitRequire = createRequire(require.resolve('@sveltejs/kit/package.json'));
const { stringify, unflatten } = await import(pathToFileURL(kitRequire.resolve('devalue')).href);

const linksDoc: BlockEditorDoc = {
	time: 0,
	version: '2.31.2',
	blocks: [
		{
			id: 'targets',
			type: 'table',
			data: {
				withHeadings: true,
				content: [
					['Case', 'Action'],
					['Standalone', ' <a href="/blog/four-projects-four-stacks"><strong>Read the stack comparison</strong></a> '],
					['Sentence', 'Read <a href="/blog/four-projects-four-stacks">this comparison</a> for details.'],
					['Two links', '<a href="/blog">Blog</a> and <a href="/projects">projects</a>'],
					['Wrapped', '<strong> <a href="/blog">Go</a> </strong>'],
					['Plain', 'No linked content'],
				],
			},
		},
	],
};

const rowHeadingsDoc: BlockEditorDoc = {
	time: 0,
	version: '2.31.2',
	blocks: [
		{
			id: 'comparison',
			type: 'table',
			data: {
				withHeadings: true,
				withRowHeadings: true,
				content: [
					['Project', 'Stack', 'Reason'],
					['<b>Site</b>', 'Static', '<a href="/projects">Read the projects</a>'],
					['Store', 'Commerce', 'A catalog and checkout'],
				],
			},
		},
	],
};

function isStandaloneLink(html: string): boolean {
	let nodes = parseDocument(html).children;
	while (true) {
		const content = nodes.filter((node) => node.type !== 'text' || node.data.trim());
		if (content.length !== 1 || content[0]!.type !== 'tag') return false;
		const element = content[0]!;
		if (element.name === 'a') return Boolean(element.attribs.href);
		if (!['b', 'strong', 'i', 'em', 'u', 'code'].includes(element.name)) return false;
		nodes = element.children;
	}
}

function stubPreparedTable(doc: BlockEditorDoc) {
	const block = doc.blocks[0]!;
	if (block.type !== 'table') return {};
	const rows = block.data.content.map((row) =>
		row.map((cell) => {
			const html = sanitizeTableCell(cell);
			return { html, standalone: isStandaloneLink(html) };
		}),
	);
	return { [block.id!]: rows };
}

async function routeInjectedTable(page: import('@playwright/test').Page, locale: string, title: string, doc: BlockEditorDoc) {
	await page.addInitScript(() => localStorage.setItem('sections-choice', 'expanded'));
	await blockExternalRequests(page);
	await page.route('**/projects/cafe-arona/__data.json*', async (route) => {
		const response = await route.fetch();
		const payload = await response.json();
		for (const node of payload.nodes ?? []) {
			if (node?.type !== 'data' || !node.data) continue;
			const data = unflatten(node.data);
			if (!data.project) continue;
			data.project.sections = [
				ProjectSectionSchema.parse({
					title: { en: title, [locale]: title },
					content: { en: doc, [locale]: doc },
				}),
			];
			data.preparedTables = { ...(data.preparedTables ?? {}), ...stubPreparedTable(doc) };
			node.data = JSON.parse(stringify(data));
		}
		await route.fulfill({ response, json: payload });
	});
}

test.describe('CMS tables', () => {
	for (const locale of ['en', 'fr', 'es'] as const) {
		test(`${locale}: table links preserve inline prose and size standalone actions across themes and widths`, async ({ page }, testInfo) => {
			test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport/theme matrix runs once on desktop.');
			await routeInjectedTable(page, locale, 'Table targets', linksDoc);
			const prefix = locale === 'en' ? '' : `/${locale}`;
			await page.goto(`${prefix}/projects`);
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			await page.locator(`a[href="${prefix}/projects/cafe-arona"]`).first().click();
			const table = page.getByRole('table').filter({ hasText: 'Standalone' }).filter({ visible: true });
			await expect(table).toBeVisible();

			for (const theme of ['dark', 'light'] as const) {
				await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
				const primary = await tokenColor(page, 'var(--primary)');
				for (const width of [320, 768, 1440]) {
					await page.setViewportSize({ width, height: 1000 });
					const standalone = table.getByRole('link', { name: 'Read the stack comparison' });
					const inline = table.getByRole('link', { name: 'this comparison' });
					expect((await standalone.boundingBox())!.height).toBeGreaterThanOrEqual(44);
					expect((await inline.boundingBox())!.height).toBeGreaterThanOrEqual(24);
					await expect(inline).toHaveCSS('display', 'inline');
					const wrapped = await table.getByRole('link', { name: 'Go', exact: true }).boundingBox();
					expect(wrapped!.height).toBeGreaterThanOrEqual(44);
					expect(wrapped!.width).toBeGreaterThanOrEqual(44);
					await expect(table.getByRole('link', { name: 'Blog', exact: true })).toHaveCSS('display', 'inline');
					await expect(standalone).toHaveCSS('text-decoration-line', 'underline');
					await expect(standalone).toHaveCSS('color', primary);
					expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
				}
			}

			const standalone = table.getByRole('link', { name: 'Read the stack comparison' });
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await standalone.focus();
			await page.keyboard.press('Tab');
			await page.keyboard.press('Shift+Tab');
			expect((await standalone.boundingBox())!.height).toBeGreaterThanOrEqual(44);
			await expect(standalone).toBeFocused();
			expect(await standalone.evaluate((node) => getComputedStyle(node).outlineStyle)).not.toBe('none');
		});

		test(`${locale}: authored row headings keep native table semantics and keyboard scroll`, async ({ page }, testInfo) => {
			test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport/theme matrix runs once on desktop.');
			await routeInjectedTable(page, locale, 'Comparison', rowHeadingsDoc);
			const prefix = locale === 'en' ? '' : `/${locale}`;
			await page.goto(`${prefix}/projects`);
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			await page.locator(`a[href="${prefix}/projects/cafe-arona"]`).first().click();

			const table = page.getByRole('table').filter({ hasText: 'A catalog and checkout' }).filter({ visible: true });
			await expect(table.getByRole('rowheader', { name: 'Site', exact: true })).toHaveAttribute('scope', 'row');
			await expect(table.getByRole('columnheader')).toHaveCount(3);
			await expect(table.getByRole('cell', { name: 'Static', exact: true })).toBeVisible();

			const region = table.locator('..');
			await expect(region).toHaveAttribute('role', 'region');
			await page.setViewportSize({ width: 320, height: 900 });
			await region.focus();
			await expect(region).toBeFocused();
			expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
			await page.keyboard.press('ArrowRight');
			await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

			for (const theme of ['light', 'dark'] as const) {
				await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
				const axe = await new AxeBuilder({ page })
					.include('.table-scroll')
					.withRules(['scope-attr-valid', 'td-headers-attr', 'scrollable-region-focusable'])
					.analyze();
				expect(axe.violations).toEqual([]);
			}
		});
	}
});
