import { expect, test, type Page } from '@playwright/test';
import { fixturePostPath } from './_support/content-fixtures';
import { nextFrames } from './_support/helpers';
import { tokenColor } from './_support/token-color';

const routes = [
	'/', '/about', '/contact', '/services', '/services/data-pipeline',
	'/projects', '/blog', '/blog/personal', '/projects/transit-data-pipeline',
	'/projects/cafe-arona', fixturePostPath('en'),
];

async function open(page: Page, path: string) {
	await page.goto(path);
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
	await page.evaluate(() => document.fonts.ready);
}

test('drawn page rules, yellow terminals and actual footer hazard tape @theme', async ({ page }) => {
	for (const path of routes) {
		await open(page, path);
		const footer = page.getByRole('contentinfo');
		await expect(footer.locator('[data-slot="footer-hazard-edge"]')).toHaveCount(1);
		await expect(footer.locator('[data-slot="footer-street-edge"]')).toHaveCount(0);
		await expect(footer.locator('[data-slot="footer-hazard-edge"]')).toHaveCSS('height', '3px');
		await expect(footer.locator('[data-slot="footer-hazard-edge"]')).toHaveCSS('background-image', /repeating-linear-gradient/);
		const boundaries = page.locator('main [data-slot="page-section-boundary"]');
		const sections = await page.locator('main [data-slot="page-section"]').count();
		await expect(boundaries).toHaveCount(Math.max(0, sections - 1));
		const primary = await tokenColor(page, 'var(--primary)');
		for (const boundary of await boundaries.all()) {
			await expect(boundary).toHaveClass(/hand-drawn-line/);
			await expect(boundary.locator('svg path')).toHaveAttribute('vector-effect', 'non-scaling-stroke');
			await expect(boundary.locator('svg path')).toHaveCSS('stroke', primary);
		}
		const rulers = await page.locator('main .dimension-line').evaluateAll((nodes) =>
			nodes.filter((node) => node.getClientRects().length > 0).length,
		);
		expect(rulers, `${path} has no visible measurement divider`).toBe(0);
		const yellow = await tokenColor(page, 'var(--accent)');
		for (const terminal of await page.locator('main [data-slot="terminal-panel"]').all()) {
			await expect(terminal).toHaveClass(/terminal-rule-line/);
			await expect(terminal.locator(':scope > .terminal-rule')).toHaveCount(0);
			await expect(terminal.locator(':scope > .terminal-titlebar')).toHaveCSS('border-bottom-color', yellow);
			await expect(terminal.locator(':scope > .terminal-titlebar')).toHaveCSS('border-bottom-style', 'solid');
		}
	}
});

test('rail text has no scroll mask and retains the supported layout', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const path of ['/', '/services', '/contact', '/projects', '/blog', '/blog/personal']) {
		await open(page, path);
		const rails = page.locator('main [data-slot="rail-title"]');
		expect(await rails.count(), path).toBeGreaterThan(0);
		for (const rail of await rails.all()) {
			await rail.evaluate((element) => {
				const section = element.closest('[data-slot="page-section"]');
				const end = section ? section.getBoundingClientRect().bottom + scrollY : document.documentElement.scrollHeight;
				const top = parseFloat(getComputedStyle(element).top) || 0;
				window.scrollTo({ top: Math.max(0, end - element.getBoundingClientRect().height / 2 - top), behavior: 'instant' });
			});
			await nextFrames(page, 2);
			await expect(rail).toHaveCSS('clip-path', 'none');
		}
		if (page.viewportSize()!.width >= 1024 && path === '/') {
			for (const rail of (await rails.all()).slice(0, 3)) await expect(rail).toHaveCSS('position', 'sticky');
		}
	}
});

for (const [path, testId] of [['/', 'proof-card'], ['/projects', 'project-card']] as const) {
	test(`${path}: a product-owned project link keeps its ring and raises its enclosing card @theme`, async ({ page }) => {
		await open(page, path);
		const wrapper = page.getByTestId(testId).first();
		const card = path === '/projects' ? wrapper.locator('[data-slot="card"]') : wrapper;
		const link = card.getByRole('link').first();
		await card.scrollIntoViewIfNeeded();
		const shadow = await card.evaluate((el) => getComputedStyle(el).boxShadow);
		for (const motion of ['no-preference', 'reduce'] as const) {
			await page.emulateMedia({ reducedMotion: motion });
			await page.keyboard.press('Tab');
			await link.focus();
			await expect(link).toBeFocused();
			await expect(link).toHaveCSS('outline-width', '2px');
			await expect(card).toHaveCSS('transform', motion === 'reduce' ? 'none' : 'matrix(1, 0, 0, 1, 0, -1)');
			await expect(card).toHaveCSS('box-shadow', shadow);
		}
	});
}

for (const route of ['/', '/services']) {
	test(`${route} card body hover also morphs its service drawing`, async ({ page, isMobile }) => {
		test.skip(isMobile, 'Hover uses mouse or pen.');
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.goto(route);
		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		const card = page.locator('.service-card').first();
		const panel = card.locator('[data-testid="service-svg-panel"]:visible');
		await panel.scrollIntoViewIfNeeded();
		const shapes = () =>
			panel.locator('svg').evaluate((svg) => new Set([...svg.querySelectorAll('path')].map((path) => path.getAttribute('d'))).size);
		await expect.poll(shapes).toBeGreaterThan(1);
		await card.locator('.service-description').hover();
		await expect.poll(shapes).toBe(1);
		expect(new URL(page.url()).pathname).toBe(route);
	});
}

test('hovering the train card outside its button morphs its drawing', async ({ page, isMobile }) => {
	test.skip(isMobile, 'Hover uses mouse or pen.');
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.goto('/about');
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
	const card = page.getByTestId('about-train');
	await card.scrollIntoViewIfNeeded();
	const drawing = () => card.locator('svg path').evaluateAll((paths) => paths.map((path) => path.getAttribute('d')).join('|'));
	const before = await drawing();
	await card.hover({ position: { x: 3, y: 3 } });
	await expect.poll(drawing).not.toBe(before);
});

test('the Services listing draws one hand-drawn divider before its closing band', async ({ page }) => {
	await page.goto('/services');
	await expect(page.getByTestId('services-cta-band')).toBeVisible();
	await expect(page.getByTestId('service-listing-page').locator('[data-slot="page-section-boundary"]')).toHaveCount(1);
	await expect(page.getByTestId('service-listing-page').locator('[data-edge-rule]')).toHaveCount(0);
});

test('Fun Facts uses an orange drawn cross within its compact quadrants', async ({ page }) => {
	await page.goto('/about');
	const card = page.getByTestId('about-metrics');
	await expect(card.getByRole('listitem')).toHaveCount(4);
	const paths = card.locator('svg path');
	await expect(paths).toHaveCount(2);
	const primary = await tokenColor(page, 'var(--primary)');
	for (const path of await paths.all()) {
		await expect(path).toHaveCSS('stroke', primary);
		await expect(path).toHaveAttribute('vector-effect', 'non-scaling-stroke');
	}
});

test('standalone content rules reuse their shared stroke at the content edge @theme', async ({ page }) => {
	await open(page, '/services');
	const reference = await page.locator('[data-testid="content-divider"]:visible path').first().getAttribute('d');
	expect(reference).toBeTruthy();

	for (const path of ['/', '/services', '/services/data-pipeline', '/projects', '/about']) {
		await open(page, path);
		for (const scale of [1, 2]) {
			await page.evaluate((value) => {
				document.documentElement.style.fontSize = `${16 * value}px`;
			}, scale);
			const rules = page.locator('[data-testid="content-divider"]:visible');
			expect(await rules.count(), `content boundaries on ${path}`).toBeGreaterThan(0);
			for (const rule of await rules.all()) {
				await expect(rule.locator('path')).toHaveAttribute('d', reference!);
				await expect(rule).toHaveAttribute('aria-hidden', 'true');
				const geometry = await rule.evaluate((element) => {
					const style = getComputedStyle(element);
					const box = element.getBoundingClientRect();
					const parent = (element as HTMLElement).offsetParent?.getBoundingClientRect();
					return {
						margin: [style.marginTop, style.marginRight, style.marginBottom, style.marginLeft],
						padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
						edgeDifference:
							style.position === 'absolute' && parent
								? Math.min(Math.abs(box.y + box.height / 2 - parent.top), Math.abs(box.y + box.height / 2 - parent.bottom))
								: 0,
					};
				});
				expect(geometry.margin).toEqual(['0px', '0px', '0px', '0px']);
				expect(geometry.padding).toEqual(['0px', '0px', '0px', '0px']);
				expect(geometry.edgeDifference, `${path} keeps the stroke at the content edge at ${scale * 100}% text`).toBeLessThanOrEqual(1);
			}
		}
	}
});

test('Home section backgrounds touch at the drawn stroke, including the end of the manifesto', async ({ page }) => {
	await open(page, '/');
	const seams = page.locator('[data-slot="page-section-boundary"]');
	await expect(seams).toHaveCount(6);
	expect(await seams.evaluateAll((lines) => lines.map((line) => line.getAttribute('data-stroke-segments')))).toEqual([
		'4', '5', '4', '5', '4', '5',
	]);
	for (const seam of await seams.all()) {
		const geometry = await seam.evaluate((element) => {
			const before = element.previousElementSibling!.getBoundingClientRect();
			const after = element.nextElementSibling!.getBoundingClientRect();
			const edge = element.getBoundingClientRect();
			const art = element.querySelector('svg')!;
			const ink = art.getBoundingClientRect();
			return {
				gap: after.top - before.bottom,
				edgeHeight: edge.height,
				clipEdge: ink.top + ink.height / 2 - before.bottom,
				clip: getComputedStyle(art).clipPath,
				left: edge.left,
				right: edge.right,
				width: innerWidth,
			};
		});
		expect(Math.abs(geometry.gap), 'no padded strip between section backgrounds').toBeLessThanOrEqual(0.5);
		expect(geometry.edgeHeight).toBe(0);
		expect(geometry.clip).toContain('50%');
		expect(Math.abs(geometry.clipEdge), 'the visible ink ends at the shared edge').toBeLessThanOrEqual(0.5);
		expect(geometry.left).toBeCloseTo(0, 0);
		expect(geometry.right).toBeCloseTo(geometry.width, 0);
	}
});
