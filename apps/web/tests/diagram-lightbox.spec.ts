import { expect, test, type Page } from '@playwright/test';
import { blockExternalRequests } from './_support/helpers';
import { installNavigationContentFixture, navigateWithContentFixture } from './_support/navigation-content-fixture';

const PAGE = '/projects/transit-data-pipeline';

async function openDiagram(page: Page, viewport: { width: number; height: number }, fixture = false) {
	await page.setViewportSize(viewport);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	if (fixture) await navigateWithContentFixture(page, PAGE);
	else await page.goto(PAGE);
	const open = page.getByRole('button', { name: 'Enlarge diagram' }).first();
	await open.scrollIntoViewIfNeeded();
	await open.click();
	const frame = page.getByTestId('article-media-diagram');
	await expect(frame.locator('svg')).toBeVisible();
	return frame;
}

function gaps(frame: Element) {
	const box = frame.getBoundingClientRect();
	const style = getComputedStyle(frame);
	const svg = frame.querySelector('svg')!.getBoundingClientRect();
	return {
		top: svg.top - (box.top + parseFloat(style.paddingTop)),
		bottom: box.bottom - parseFloat(style.paddingBottom) - svg.bottom,
		left: svg.left - (box.left + parseFloat(style.paddingLeft)),
		right: box.right - parseFloat(style.paddingRight) - svg.right,
		paddingTop: parseFloat(style.paddingTop),
		paddingBottom: parseFloat(style.paddingBottom),
		overflows: frame.scrollHeight > frame.clientHeight,
	};
}

test.describe('enlarged diagrams and Mermaid fallbacks', () => {
	test.beforeEach(({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit lightbox viewports and chunk failure checks run once on desktop.');
	});

	test('a diagram shorter than its frame is centered both ways', async ({ page }) => {
		const frame = await openDiagram(page, { width: 390, height: 844 });
		const g = await frame.evaluate(gaps);
		expect(g.overflows).toBe(false);
		expect(g.paddingBottom).toBe(g.paddingTop);
		expect(Math.abs(g.top - g.bottom)).toBeLessThanOrEqual(2);
		expect(Math.abs(g.left - g.right)).toBeLessThanOrEqual(2);
	});

	test('a diagram taller than its frame starts at the top and scrolls to its end', async ({ page }) => {
		const assertFixture = await installNavigationContentFixture(page, (data) => {
			for (const item of data) {
				if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
				const row = item as Record<string, number>;
				if (typeof data[row.code!] !== 'string' || !/mermaid\s/.test(data[row.code!] as string)) continue;
				const code =
					'mermaid\nflowchart TD\n' +
					Array.from({ length: 14 }, (_, i) => `N${i}["Test stage ${i}"] --> N${i + 1}["Test stage ${i + 1}"]`).join('\n');
				row.code = data.push(code) - 1;
				return 1;
			}
			return 0;
		});
		const frame = await openDiagram(page, { width: 1440, height: 900 }, true);
		assertFixture();
		const start = await frame.evaluate(gaps);
		expect(start.overflows).toBe(true);
		expect(start.top).toBeGreaterThanOrEqual(-1);
		const end = await frame.evaluate((node) => {
			node.scrollTop = node.scrollHeight;
			const box = node.getBoundingClientRect();
			return box.bottom - node.querySelector('svg')!.getBoundingClientRect().bottom;
		});
		expect(end).toBeGreaterThanOrEqual(-1);
	});

	test('the published horizontal Transit diagram fits and centers in a desktop frame', async ({ page }) => {
		const frame = await openDiagram(page, { width: 1440, height: 900 });
		const g = await frame.evaluate(gaps);
		expect(g.overflows).toBe(false);
		expect(Math.abs(g.top - g.bottom)).toBeLessThanOrEqual(2);
		expect(Math.abs(g.left - g.right)).toBeLessThanOrEqual(2);
	});

	test('diagram load failure shows a localized explanation in EN, FR, and ES', async ({ page }) => {
		await blockExternalRequests(page);
		const pendingChunks = new Set<Promise<void>>();
		await page.route('**/_app/immutable/chunks/*.js', (route) => {
			const pending = (async () => {
				const response = await route.fetch();
				if ((await response.text()).includes('mermaidAPI')) await route.abort();
				else await route.fulfill({ response });
			})();
			pendingChunks.add(pending);
			return pending.finally(() => { pendingChunks.delete(pending); });
		});
		try {
			for (const locale of ['en', 'fr', 'es'] as const) {
				const prefix = locale === 'en' ? '' : `/${locale}`;
				await page.goto(`${prefix}/projects/transit-data-pipeline`);
				const diagram = page.getByTestId('mermaid-diagram').first();
				await diagram.scrollIntoViewIfNeeded();
				await expect(diagram.locator('figcaption')).toContainText(
					{
						en: 'The diagram could not be displayed.',
						fr: "Le diagramme n'a pas pu s'afficher.",
						es: 'No se pudo mostrar el diagrama.',
					}[locale],
				);
			}
		} finally {
			while (pendingChunks.size) await Promise.all(pendingChunks);
			await page.unrouteAll({ behavior: 'wait' });
		}
	});
});
