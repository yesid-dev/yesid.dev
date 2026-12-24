import { test, expect, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow } from '@yesid/config/playwright';
import { tokenColor } from './_support/token-color';

const proofUrl = 'https://example.org/metric-layout-evidence';

// Intercept SvelteKit navigation data to exercise pages with synthetic metric proof metadata.
async function installMetricProofFixture(page: Page) {
	let replacements = 0;
	await page.route('**/__data.json*', async (route) => {
		const response = await route.fetch();
		const payload = await response.json();
		for (const node of payload.nodes ?? []) {
			const data: unknown[] = node?.data;
			if (!Array.isArray(data)) continue;
			const ref = (value: unknown) => data.push(value) - 1;
			for (const item of [...data]) {
				if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
				const row = item as Record<string, number>;
				const id = data[row.id!];
				if (id === 'web-development' || id === 'data-pipeline') delete row.impactMetric;
				if (id === 'analytics-reporting' || id === 'database-engineering') {
					const metric = data[row.impactMetric!] as Record<string, number>;
					if (!metric) continue;
					metric.sourceUrl = ref(proofUrl);
					metric.asOf = ref('2026-11-04');
					if (id === 'database-engineering') {
						metric.value = ref({ en: ref('$50–60/mo → $0'), fr: ref('50–60 $/mois → 0 $'), es: ref('$50–60/mes → $0') });
						metric.label = ref({ en: ref('Managed database and worker hosting, moved to a free VM'), fr: ref('Hébergement de la base de données et du worker, déplacés vers une VM gratuite'), es: ref('Alojamiento de base de datos y worker, trasladados a una VM gratuita') });
					}
					replacements++;
				}
				if (row.impactMetrics !== undefined) {
					const metrics = data[row.impactMetrics] as number[];
					const metric = data[metrics?.[0]!] as Record<string, number>;
					if (metric) {
						metric.sourceUrl = ref(proofUrl);
						metric.asOf = ref('2026-11-04');
						replacements++;
					}
				}
			}
		}
		await route.fulfill({ response, json: payload });
	});
	return () => expect(replacements, 'the real page received synthetic metric proof').toBeGreaterThan(0);
}

async function navigateWithMetricFixture(page: Page, path: string) {
	await page.goto('/contact', { waitUntil: 'domcontentloaded' });
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
	await page.evaluate((destination) => {
		const link = document.createElement('a');
		link.href = destination;
		link.textContent = 'Metric layout test destination';
		link.dataset.testid = 'metric-layout-destination';
		link.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647';
		document.body.append(link);
	}, path);
	await page.getByTestId('metric-layout-destination').click();
	await page.waitForURL((url) => url.pathname.replace(/\/$/, '') === path.replace(/\/$/, ''), { waitUntil: 'domcontentloaded' });
	await expect(page.getByTestId('page-contact')).toHaveCount(0);
	await page.getByTestId('metric-layout-destination').evaluate((el) => el.remove());
	await page.evaluate(() => document.fonts.ready);
}

for (const locale of ['en', 'fr', 'es']) {
	const prefix = locale === 'en' ? '' : `/${locale}`;
	test(`${locale} home metric cards stay compact without source or date proof`, async ({ page }, testInfo) => {
		test.skip(!['desktop', 'tablet', 'phone'].includes(testInfo.project.name), 'Layout checks run on desktop, tablet, and phone.');
		if (testInfo.project.name === 'phone') await page.setViewportSize({ width: 412, height: 915 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const assertFixture = await installMetricProofFixture(page);
		await navigateWithMetricFixture(page, `${prefix}/`);
		const cards = page.locator('.service-card');
		await expect(cards).toHaveCount(4);
		assertFixture();
		await expect(cards.nth(0).getByTestId('service-metric')).toHaveCount(0);
		await expect(cards.nth(1).getByTestId('service-metric')).toHaveCount(0);
		await expect(cards.nth(2).getByTestId('service-metric')).toBeVisible();
		await expect(cards.nth(3).getByTestId('service-metric')).toBeVisible();
		await expectNoMetricProof(page);
		for (const card of await cards.all()) {
			await card.scrollIntoViewIfNeeded();
			const geometry = await card.evaluate((el) => {
				const content = el.querySelector('.service-body')!;
				const last = content.querySelector('.service-description')!;
				const metric = el.querySelector('.service-foot');
				const bounds = el.getBoundingClientRect();
				return {
					blank: (metric?.getBoundingClientRect().top ?? bounds.bottom) - last.getBoundingClientRect().bottom,
					height: bounds.height,
				};
			});
			if (page.viewportSize()!.width < 1024) expect(geometry.blank, 'only normal content padding remains').toBeLessThan(40);
		}
		if (page.viewportSize()!.width >= 1024) {
			const heights = await cards.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
			expect(Math.abs(heights[0]! - heights[1]!)).toBeLessThan(1);
			expect(Math.abs(heights[2]! - heights[3]!)).toBeLessThan(1);
		}
		if (page.viewportSize()!.width <= 412) {
			const longMetric = cards.nth(3).getByTestId('service-metric');
			const value = await longMetric.locator('.metric-value').boundingBox();
			const label = await longMetric.locator('.metric-label').boundingBox();
			expect(label!.y, 'long labels use a full line below the value').toBeGreaterThanOrEqual(value!.y + value!.height - 1);
			const lineHeight = await longMetric.locator('.metric-value').evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
			expect(value!.height, 'the long value fits on one phone line').toBeLessThanOrEqual(lineHeight + 1);
		}
		await expectNoMetricProof(page);
		await expectNoHorizontalOverflow(page, ['.service-card', '.service-foot', '[data-testid="metric-proof"]']);
	});

	for (const path of ['/services', '/services/database-engineering', '/projects/transit-data-pipeline']) {
		test(`${locale} ${path} keeps metrics readable without proof`, async ({ page }, testInfo) => {
			test.skip(!['desktop', 'tablet', 'phone'].includes(testInfo.project.name), 'Layout checks run on desktop, tablet, and phone.');
			if (testInfo.project.name === 'phone') await page.setViewportSize({ width: 412, height: 915 });
			await page.emulateMedia({ reducedMotion: 'reduce' });
			const assertFixture = await installMetricProofFixture(page);
			await navigateWithMetricFixture(page, `${prefix}${path}`);
			assertFixture();
			await expectNoMetricProof(page);
			if (path.startsWith('/projects/')) {
				const panel = page.getByTestId('project-impact-card').filter({ visible: true });
				await expect(panel.locator('.metric-value').first()).toBeVisible();
			}
			if (path === '/services/database-engineering' && page.viewportSize()!.width >= 1024) {
				const value = page.locator('.impact-metric .metric-value');
				const lines = await value.evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
				expect(lines, 'the rail reads a long value in at most two lines').toBeLessThanOrEqual(2.1);
			}
			await expectNoHorizontalOverflow(page, ['.metric-inline', '.impact-metric', '[data-testid="project-impact-card"]', '[data-testid="metric-proof"]']);
		});
	}
}

for (const forcedColors of ['none', 'active'] as const) {
	for (const index of [0, 3]) {
		test(`home card ${index} keyboard outlines remain inside the clip, forced colors ${forcedColors}`, async ({ page }, testInfo) => {
			test.skip(testInfo.project.name !== 'desktop', 'Keyboard focus outline matrix runs once on desktop.');
			await page.emulateMedia({ reducedMotion: 'reduce', forcedColors });
			await installMetricProofFixture(page);
			await navigateWithMetricFixture(page, '/');
			const card = page.locator('.service-card').nth(index);
			const link = card.getByRole('link');
			await link.scrollIntoViewIfNeeded();
			await link.focus();
			await page.keyboard.press('Shift+Tab');
			await page.keyboard.press('Tab');
			await expect(link).toBeFocused();
			const expectedColor = await tokenColor(page, forcedColors === 'active' ? 'CanvasText' : 'var(--primary)');
			const ring = await link.evaluate((el) => {
				const overlay = getComputedStyle(el, '::after');
				const style = overlay.content !== 'none' ? overlay : getComputedStyle(el);
				const width = parseFloat(style.outlineWidth);
				const outset = width + parseFloat(style.outlineOffset);
				const box = el.getBoundingClientRect();
				const card = el.closest('[data-slot="card"]')!;
				const clip = card.getBoundingClientRect();
				return {
					keyboardVisible: el.matches(':focus-visible'),
					style: style.outlineStyle,
					width,
					color: style.outlineColor,
					clippedEdges: [
						box.left - outset < clip.left + card.clientLeft,
						box.top - outset < clip.top + card.clientTop,
						box.right + outset > clip.left + card.clientLeft + card.clientWidth,
						box.bottom + outset > clip.top + card.clientTop + card.clientHeight,
					].filter(Boolean).length,
				};
			});
			expect(ring.keyboardVisible).toBe(true);
			expect(ring.style).toBe('solid');
			expect(ring.width).toBeGreaterThanOrEqual(2);
			expect(ring.color).toBe(expectedColor);
			expect(ring.clippedEdges, `card ${index} has its full keyboard outline inside the overflow clip`).toBe(0);
		});
	}
}

async function expectNoMetricProof(page: import('@playwright/test').Page) {
	await expect(page.getByTestId('metric-proof')).toHaveCount(0);
	await expect(page.locator(`a[href="${proofUrl}"]`)).toHaveCount(0);
	await expect(page.locator('time[datetime="2026-11-04"]')).toHaveCount(0);
}
