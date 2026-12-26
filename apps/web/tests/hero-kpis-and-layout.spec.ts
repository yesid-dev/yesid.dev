import { test, expect } from '@playwright/test';
import contract from '../../../contracts/kpis-v1.examples.json' with { type: 'json' };
import { AVAILABLE_LOCALES as PUBLISHED_LOCALES } from '../src/lib/utils/locale';
import { nextFrames } from './_support/helpers';

test.describe('Hero annotation geometry, anchors, and links', () => {
	for (const locale of PUBLISHED_LOCALES) {
		test(`${locale}: hero content, punctuation dot, and annotation arrow remain clear`, async ({ page }, testInfo) => {
			test.skip(testInfo.project.name === 'reduced-motion', 'Geometry does not depend on motion.');
			await page.goto(locale === 'en' ? '/' : `/${locale}`);
			await expect(page.getByTestId('hero-dot-replay')).toBeEnabled();
			await page.evaluate(() => document.fonts.ready);
			const annotation = page.getByTestId('hero-banner').getByTestId('hero-dot-annotation');
			await expect(annotation).toBeVisible();
			await annotation.evaluate(async (svg) => {
				await Promise.allSettled(svg.getAnimations({ subtree: true }).map((a) => a.finished));
			});
			const geometry = await page.evaluate(() => {
				const get = (id: string) => document.querySelector(`[data-testid="${id}"]`)!;
				const rect = (id: string) => get(id).getBoundingClientRect();
				const label = rect('hero-annotation-label');
				const annotation = get('hero-dot-annotation');
				const dot = rect('hero-dot');
				const lastWord = get('hero-dot-replay').closest('.hero-title-tail')!.getBoundingClientRect();
				const path = get('hero-annotation-arrow') as SVGPathElement;
				const matrix = path.getScreenCTM()!;
				const length = path.getTotalLength();
				const tip = path.getPointAtLength(length).matrixTransform(matrix);
				const obstacles: DOMRect[] = ['hero-heading'].flatMap((id) => {
					const range = document.createRange();
					const ink = document.createElement('canvas').getContext('2d')!;
					const nodes = document.createTreeWalker(get(id), NodeFilter.SHOW_TEXT);
					const rectangles: DOMRect[] = [];
					while (nodes.nextNode()) {
						if (!nodes.currentNode.textContent?.trim()) continue;
						range.selectNodeContents(nodes.currentNode);
						const style = getComputedStyle(nodes.currentNode.parentElement!);
						ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
						const metrics = ink.measureText(nodes.currentNode.textContent!);
						for (const box of range.getClientRects()) {
							const baseline = box.top + metrics.fontBoundingBoxAscent;
							rectangles.push(
								new DOMRect(box.left, baseline - metrics.actualBoundingBoxAscent, box.width, metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent),
							);
						}
					}
					return rectangles;
				});
				for (const id of ['nav-pill', 'hero-subtitle', 'hero-cta-project', 'hero-cta-contact', 'hero-transit-card']) {
					const element = get(id);
					if (element.checkVisibility()) obstacles.push(element.getBoundingClientRect());
				}
				const overlaps = (r: DOMRect) => label.left < r.right && label.right > r.left && label.top < r.bottom && label.bottom > r.top;
				let arrowHits = 0;
				let letteringHits = 0;
				const glyphs = Array.from(get('hero-annotation-label').querySelectorAll<SVGPathElement>('path'));
				const joinAllowance = Math.max(1, parseFloat(getComputedStyle(path).strokeWidth) * 3);
				for (let distance = joinAllowance; distance <= length; distance++) {
					const point = path.getPointAtLength(distance).matrixTransform(matrix);
					if (glyphs.some((glyph) => glyph.isPointInStroke(point.matrixTransform(glyph.getScreenCTM()!.inverse())))) letteringHits++;
				}
				const wrappedValues = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="hero-transit-figure"] dd'))
					.filter((el) => el.checkVisibility())
					.filter((el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight) * 1.5 || el.scrollWidth > el.clientWidth + 1).length;
				for (let i = 0; i <= 100; i++) {
					const p = path.getPointAtLength((length * i) / 100).matrixTransform(matrix);
					if (obstacles.some((r) => p.x > r.left - 1 && p.x < r.right + 1 && p.y > r.top - 1 && p.y < r.bottom + 1)) arrowHits++;
				}
				// The shaft comes down right of the dot, and nothing the arrow draws is cut off.
				const drawnRight = Math.max(...[path, get('hero-annotation-tip')].map((mark) => mark.getBoundingClientRect().right));
				const visibleRight = getComputedStyle(annotation).overflowX === 'visible' ? innerWidth : annotation.getBoundingClientRect().right;
				const shaft = Array.from({ length: 101 }, (_, i) => path.getPointAtLength((length * i) / 100).matrixTransform(matrix)).filter(
					(point) => point.y > label.bottom && point.y < tip.y - 12,
				);
				return {
					arrowCutOff: drawnRight - visibleRight,
					shaftRightOfTip: Math.max(...shaft.map((point) => point.x)) - tip.x,
					overflow: Math.max(document.body.scrollWidth, document.documentElement.scrollWidth) - innerWidth,
					dotOnWordLine: dot.top + dot.height / 2 >= lastWord.top && dot.top + dot.height / 2 <= lastWord.bottom,
					labelInside: label.left >= 0 && label.right <= innerWidth && label.top >= rect('nav-pill').bottom,
					headlineClearsNav: rect('hero-line1').top >= rect('nav-pill').bottom,
					labelHits: obstacles.filter(overlaps).length,
					arrowHits,
					letteringHits,
					wrappedValues,
					tipDistance: Math.hypot(tip.x - (dot.left + dot.width / 2), tip.y - (dot.top + dot.height / 2)),
					dotWidth: dot.width,
					textBottom: document.querySelector('.hero-viewport-text')!.getBoundingClientRect().bottom,
					transitTop: rect('hero-transit-card').top,
				};
			});
			expect(geometry.overflow).toBeLessThanOrEqual(1);
			expect(geometry.arrowCutOff).toBeLessThanOrEqual(0);
			expect(geometry.shaftRightOfTip).toBeGreaterThan(4);
			expect(geometry.dotOnWordLine).toBe(true);
			expect(geometry.headlineClearsNav).toBe(true);
			expect(geometry.labelInside).toBe(true);
			expect(geometry.labelHits).toBe(0);
			expect(geometry.arrowHits).toBe(0);
			expect(geometry.letteringHits).toBe(0);
			expect(geometry.wrappedValues).toBe(0);
			expect(geometry.tipDistance).toBeLessThan(Math.max(24, geometry.dotWidth * 2));
			if (page.viewportSize()!.width < 1024) expect(geometry.transitTop).toBeGreaterThanOrEqual(geometry.textBottom);
		});
	}

	test('Transit card links its case study here and opens site and repo in new tabs', async ({ page, context }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Link popup check runs once on desktop.');
		await context.route('https://transitstats.ca/**', (route) => route.fulfill({ body: '<title>transitstats.ca</title>' }));
		await context.route('https://github.com/**', (route) => route.fulfill({ body: '<title>Repo</title>' }));
		await page.goto('/');
		const links = page.getByTestId('hero-transit-card').getByTestId('home-project-links');
		await expect(links.getByRole('link', { name: 'transitstats.ca case study' })).toHaveAttribute('href', '/projects/transit-data-pipeline');
		for (const [name, url] of [
			['transitstats.ca website (opens in a new tab)', 'https://transitstats.ca/'],
			['transitstats.ca repo (opens in a new tab)', /github\.com/],
		] as const) {
			const link = links.getByRole('link', { name });
			await expect(link).toHaveAttribute('rel', /noopener/);
			expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
			const popup = page.waitForEvent('popup');
			await link.click();
			const opened = await popup;
			await expect(opened).toHaveURL(url);
			await opened.close();
		}
	});

	test('punctuation dot stays attached, short phones fit CTAs, and desktop anchors hold without late content', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport geometry checks run once on desktop.');
		await page.emulateMedia({ reducedMotion: 'reduce' });

		// Punctuation stays on the final word's line across widths in all locales.
		for (const locale of PUBLISHED_LOCALES) {
			await page.goto(locale === 'en' ? '/' : `/${locale}`);
			await page.evaluate(() => document.fonts.ready);
			for (const width of [360, 390, 768, 1024, 1440]) {
				await page.setViewportSize({ width, height: 900 });
				await nextFrames(page, 2);
				const together = await page.evaluate(() => {
					const word = document.querySelector('[data-testid="hero-dot-replay"]')!.closest('.hero-title-tail')!.getBoundingClientRect();
					const dot = document.querySelector('[data-testid="hero-dot"]')!.getBoundingClientRect();
					return dot.top + dot.height / 2 >= word.top && dot.top + dot.height / 2 <= word.bottom;
				});
				expect(together, `${locale} ${width}px punctuation stays on final word line`).toBe(true);
			}
		}

		// Short phones fit subtitle and both CTAs in the first screen.
		for (const viewport of [
			{ width: 375, height: 640 },
			{ width: 360, height: 600 },
		]) {
			await page.setViewportSize(viewport);
			await page.goto('/');
			await expect(page.getByTestId('hero-cta-contact')).toBeVisible();
			await page.evaluate(() => document.fonts.ready);
			await expect(page.getByTestId('hero-subtitle')).toHaveCSS('font-size', '19px');
			const boxes = await page.evaluate(() =>
				['hero-subtitle', 'hero-cta-project', 'hero-cta-contact'].map((id) => {
					const box = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect();
					return { id, top: box.top, bottom: box.bottom };
				}),
			);
			for (const box of boxes) expect(box.bottom).toBeLessThanOrEqual(viewport.height);
			expect(boxes[0]!.bottom).toBeLessThanOrEqual(boxes[1]!.top);
		}

		// Desktop two-column offer and card hold anchors without late hero content and at 200% zoom.
		const measure = () =>
			page.evaluate(() => {
				const box = (el: Element) => el.getBoundingClientRect().toJSON();
				const grid = document.querySelector('[data-testid="hero-text-container"] .hero-grid')!;
				return {
					block: box(grid.firstElementChild!),
					card: box(document.querySelector('[data-testid="hero-transit-card"]')!),
					pill: box(document.querySelector('[data-testid="nav-pill"]')!),
					heading: box(document.querySelector('[data-testid="hero-heading"]')!),
					actions: box(document.querySelector('[data-testid="hero-cta-project"]')!),
					overflow: Math.max(document.body.scrollWidth, document.documentElement.scrollWidth) - innerWidth,
				};
			});

		for (const [width, height] of [
			[1024, 900],
			[1280, 760],
			[1440, 900],
			[1920, 1080],
		] as const) {
			await page.setViewportSize({ width, height });
			await page.goto('/');
			await expect(page.getByTestId('hero-transit-card')).toBeVisible();
			await page.evaluate(() => document.fonts.ready);
			const geometry = await measure();
			const withoutLateContent = await page.evaluate(() => {
				const heading = document.querySelector('[data-testid="hero-heading"]')!;
				const card = document.querySelector('[data-testid="hero-transit-card"]')!;
				const late = [
					document.querySelector('[data-testid="hero-cta-project"]')!.parentElement!,
					document.querySelector('[data-testid="hero-transit-figures"]')!,
				].map((node) => ({ node, parent: node.parentNode!, next: node.nextSibling }));
				try {
					for (const { node } of late) node.remove();
					return { headingTop: heading.getBoundingClientRect().top, cardTop: card.getBoundingClientRect().top };
				} finally {
					for (const { node, parent, next } of late) parent.insertBefore(node, next);
				}
			});
			expect(withoutLateContent).toEqual({ headingTop: geometry.heading.top, cardTop: geometry.card.top });
			expect(Math.abs(geometry.heading.left - geometry.block.left)).toBeLessThanOrEqual(1);
			expect(Math.abs(geometry.actions.left - geometry.block.left)).toBeLessThanOrEqual(1);
			expect(geometry.block.right).toBeLessThanOrEqual(geometry.card.left + 1);
			expect(geometry.block.top).toBeGreaterThanOrEqual(geometry.pill.bottom - 1);
			expect(geometry.overflow).toBeLessThanOrEqual(1);
		}

		await page.setViewportSize({ width: 1280, height: 700 });
		await page.goto('/');
		await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
		await page.evaluate(() => document.fonts.ready);
		const enlarged = await measure();
		expect(enlarged.block.top).toBeGreaterThanOrEqual(enlarged.pill.bottom - 1);
		expect(enlarged.overflow).toBeLessThanOrEqual(1);
	});
});

test.describe('Live Transit KPIs and touch demo', () => {
	for (const { name, figures } of [
		{ name: 'live', figures: 3 },
		{ name: 'no-delay-reading', figures: 2 },
	]) {
		test(`live Transit card shows ${figures} figures without overflow (${name})`, async ({ page }, testInfo) => {
			test.skip(!['desktop', 'phone'].includes(testInfo.project.name), 'Desktop and phone contract coverage.');
			await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
			await page.emulateMedia({ reducedMotion: 'reduce' });
			const { body } = contract.examples.find((example) => example.name === name)!;
			await page.route('https://transit.yesid.dev/api/v1/kpis', (route) => route.fulfill({ json: body }));
			await page.goto('/');
			const card = page.getByTestId('hero-transit-card');
			await expect(page.getByTestId('hero-transit-proof')).toHaveAttribute('data-state', 'live');
			await expect(page.getByTestId('hero-transit-state')).toHaveText(/^Live · updated/);
			await expect(page.getByTestId('hero-transit-figure')).toHaveCount(figures);
			await expect(page.getByTestId('hero-transit-figures')).toContainText('10');
			if (figures === 3) await expect(page.getByTestId('hero-transit-figures')).toContainText('of 6');
			await page.evaluate(() => document.fonts.ready);
			const geometry = await card.evaluate((el) => {
				const box = el.getBoundingClientRect();
				const boxes = [...el.querySelectorAll('[data-testid="hero-transit-figure"]')].map((figure) => {
					const rect = figure.getBoundingClientRect();
					const value = figure.querySelector('dd')!;
					return { bottom: rect.bottom, left: rect.left, right: rect.right, clipped: value.scrollWidth > value.clientWidth + 1 };
				});
				return { width: innerWidth, left: box.left, right: box.right, bottom: box.bottom, boxes, overflow: document.documentElement.scrollWidth - innerWidth };
			});
			expect(geometry.overflow).toBeLessThanOrEqual(1);
			expect(geometry.left).toBeGreaterThanOrEqual(0);
			expect(geometry.right).toBeLessThanOrEqual(geometry.width);
			// The figures share the whole width of a wide card and stack in a narrow one.
			const first = geometry.boxes[0]!;
			const last = geometry.boxes.at(-1)!;
			if (last.left > first.left) expect(geometry.right - last.right).toBeLessThan((first.right - first.left) / 2);
			else expect(last.bottom).toBeGreaterThan(first.bottom);
			for (const figure of geometry.boxes) {
				expect(figure.bottom).toBeLessThan(geometry.bottom);
				expect(figure.left).toBeGreaterThanOrEqual(geometry.left);
				expect(figure.right).toBeLessThanOrEqual(geometry.right);
				expect(figure.clipped).toBe(false);
			}
		});
	}

	test('mobile hero demo example responds to a tap and primary CTA opens Contact', async ({ page }, testInfo) => {
		test.skip(!['phone', 'tablet'].includes(testInfo.project.name), 'Tap is exercised on touch projects.');
		await page.goto('/');
		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		const figures = page.getByTestId('hero-transit-figures');
		const initial = await figures.textContent();
		await page.getByTestId('hero-regenerate').tap();
		await expect(figures).not.toHaveText(initial!);
		await page.getByTestId('hero-cta-project').tap();
		await expect(page).toHaveURL(/\/contact$/);
	});

	test('Transit figure words never split across widths and locales', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Figure word-fit matrix runs once on desktop.');
		for (const locale of PUBLISHED_LOCALES) {
			await page.goto(locale === 'en' ? '/' : `/${locale}`);
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			await page.evaluate(() => document.fonts.ready);
			for (const width of [320, 390, 1440]) {
				await page.setViewportSize({ width, height: 900 });
				const figures = page.getByTestId('hero-transit-figure');
				await expect(figures).toHaveCount(3);
				const geometry = await figures.evaluateAll((nodes) => {
					const splits: string[] = [];
					const outside: string[] = [];
					for (const el of nodes) {
						const box = el.getBoundingClientRect();
						for (const part of el.querySelectorAll('dt, dd')) {
							const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
							while (walker.nextNode()) {
								const node = walker.currentNode;
								for (const match of (node.textContent ?? '').matchAll(/[\p{L}\p{N}]+/gu)) {
									const range = document.createRange();
									range.setStart(node, match.index);
									range.setEnd(node, match.index + match[0].length);
									const rects = [...range.getClientRects()].filter((r) => r.width > 0);
									if (rects.length > 1) splits.push(match[0]);
									if (rects.some((r) => r.left < box.left - 1 || r.right > box.right + 1)) outside.push(match[0]);
								}
							}
						}
					}
					return { splits, outside };
				});
				expect(geometry, `${locale} at ${width}px`).toEqual({ splits: [], outside: [] });
			}
		}
	});
});
