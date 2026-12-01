import { siteLabels } from '../../src/lib/content/site-labels';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { compositedContrast, gotoFirstDetail, serviceDetailLinks } from '../_support/helpers';

test.skip(({ viewport }) => viewport!.width < 1024, 'Desktop composition or viewport-independent.');

const THEMES = ['dark', 'light'] as const;
const DETAIL = '/services/data-pipeline';

const css = (locator: Locator, property: string, pseudo?: string) =>
	locator.evaluate(
		(el, [prop, ps]) => getComputedStyle(el, ps || null).getPropertyValue(prop),
		[property, pseudo ?? ''] as const,
	);

async function openThemed(page: Page, path: string, theme: (typeof THEMES)[number] = 'dark') {
	await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
	await page.goto(path);
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
	await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

test.describe('/services/[id] detail page content', () => {
	test('service detail page renders with hero SVG panel', async ({ page }) => {
		await gotoFirstDetail(page, '/services', serviceDetailLinks, 'service-detail-page');

		const svgPanel = page.locator('.hero-art [data-testid="service-svg-panel"] svg').first();
		await expect(svgPanel).toBeVisible();
		const box = await svgPanel.boundingBox();
		expect(box?.width).toBeGreaterThan(0);
		expect(box?.height).toBeGreaterThan(0);
	});

	test('service detail renders station tabs in navigate mode', async ({ page }) => {
		await gotoFirstDetail(page, '/services', serviceDetailLinks, 'service-detail-page');

		const tabsBar = page.locator('.tabs-bar');
		await expect(tabsBar).toBeVisible();

		const tabLinks = tabsBar.locator('a.station-tab');
		expect(await tabLinks.count()).toBeGreaterThan(0);
		await expect(tabLinks.first()).toBeVisible();

		await expect(tabLinks.first()).toHaveAttribute('href', /\/services\//);
		expect(await tabsBar.locator('a.station-tab[data-active="true"]').count()).toBe(1);
	});

	test('service detail shows impact metric when present', async ({ page }) => {
		await gotoFirstDetail(page, '/services', serviceDetailLinks, 'service-detail-page');

		const metricValue = page.locator('.impact-metric .metric-value');
		await expect(metricValue).toBeVisible();
		expect((await metricValue.textContent())?.trim().length).toBeGreaterThan(0);

		const metricLabel = page.locator('.impact-metric .label-reading');
		await expect(metricLabel).toBeVisible();
		expect((await metricLabel.textContent())?.trim().length).toBeGreaterThan(0);
	});

	test('service detail renders value-proposition + deliverables sections', async ({ page }) => {
		await gotoFirstDetail(page, '/services', serviceDetailLinks, 'service-detail-page');

		await expect(
			page.locator('h2.section-title', { hasText: siteLabels.servicesChrome.detail.valuePropositionHeading.en }),
		).toBeVisible();
		await expect(
			page.locator('h2.section-title', { hasText: siteLabels.servicesChrome.detail.deliverablesHeading.en }),
		).toBeVisible();

		const deliverables = page.locator('.deliverables-grid .deliverable-item');
		expect(await deliverables.count()).toBeGreaterThan(0);
	});

	test('service detail renders related projects section', async ({ page }) => {
		await gotoFirstDetail(page, '/services', serviceDetailLinks, 'service-detail-page');

		const relatedHeading = page
			.locator('h2.section-title')
			.filter({ hasText: siteLabels.servicesChrome.detail.relatedProjectsHeading.en })
			.first();
		await expect(relatedHeading).toBeVisible();

		const projectLinks = page.locator('.projects-panel .projects-list a.project-link');
		expect(await projectLinks.count()).toBeGreaterThan(0);
		await expect(projectLinks.first()).toBeVisible();
		await expect(projectLinks.first()).toHaveAttribute('href', /\/projects\//);
	});

	test('service detail back link navigates to /services', async ({ page }) => {
		await gotoFirstDetail(page, '/services', serviceDetailLinks, 'service-detail-page');

		const backLink = page.locator('a.back-link[href$="/services"]').first();
		await expect(backLink).toBeVisible();
		expect((await backLink.textContent())?.trim().length).toBeGreaterThan(0);
	});
});

test.describe('service detail orange strip, layout, alignment, and phone opening', () => {
	test.beforeEach(({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport/theme matrix runs once on desktop.');
	});

	for (const theme of THEMES) {
		test(`detail ${theme}: orange strip reaches window top behind a legible pill`, async ({ page }) => {
			for (const width of [390, 1440]) {
				await page.setViewportSize({ width, height: 900 });
				await openThemed(page, DETAIL, theme);
				const strip = page.getByTestId('station-strip');
				const orange = await css(strip, 'background-color');
				expect(orange).toBe('rgb(224, 120, 0)');
				expect(await css(strip, 'background-color', '::before')).toBe(orange);
				const reach = await strip.evaluate((el) => el.getBoundingClientRect().top - parseFloat(getComputedStyle(el, '::before').height));
				expect(reach, 'the band reaches the window top edge').toBeLessThanOrEqual(0);

				const pill = page.getByTestId('nav-pill');
				const pillBox = (await pill.boundingBox())!;
				const stripBox = (await strip.boundingBox())!;
				expect(pillBox.y + pillBox.height).toBeLessThanOrEqual(stripBox.y + 1);
				const pillFill = await css(pill, 'background-color');
				for (const link of await pill.locator('a:visible').all()) {
					const ratio = await compositedContrast(page, await css(link, 'color'), [orange, pillFill]);
					expect(ratio, `pill link legible over orange (${theme}, ${width})`).toBeGreaterThanOrEqual(4.5);
				}

				for (const station of await strip.locator('.station-tab').all()) {
					const back = await css(station, 'background-color');
					const ratio = await compositedContrast(page, await css(station, 'color'), [orange, back]);
					expect(ratio, `station text meets 4.5:1 (${theme}, ${width})`).toBeGreaterThanOrEqual(4.5);
				}
			}
		});
	}

	test('strip marks current service as aria-current="page" and scrolls away on detail page', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await openThemed(page, DETAIL);
		const nav = page.getByRole('navigation', { name: 'Service navigation' });
		await expect(nav.getByRole('link')).toHaveCount(4);
		await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
		await expect(nav.getByTestId('station-tab-data-pipeline')).toHaveAttribute('aria-current', 'page');
		await expect(nav.getByTestId('station-tab-web-development')).toHaveAttribute('href', '/services/web-development');

		const strip = page.getByTestId('station-strip');
		const before = (await strip.boundingBox())!;
		await page.evaluate(() => window.scrollTo(0, 900));
		await expect.poll(async () => (await strip.boundingBox())!.y).toBe(before.y - 900);
	});

	test('closing-band divider follows page rule with none before footer', async ({ page }) => {
		await openThemed(page, DETAIL);
		await expect(page.locator('main [data-slot="page-section"]')).toHaveCount(3);
		await expect(page.locator('main [data-slot="page-section-boundary"]')).toHaveCount(2);
		const last = page.locator('main [data-slot="page-section"]').last();
		await expect(last.getByTestId(/cta-band$/)).toBeVisible();
		await expect(last.getByRole('link', { name: /./ }).first()).toBeVisible();
		const gap = await page.evaluate(() => {
			const band = [...document.querySelectorAll('main [data-slot="page-section"]')].at(-1)!.getBoundingClientRect();
			const edge = document.querySelector('[data-slot="footer-hazard-edge"]')!.getBoundingClientRect();
			const visible = [...document.querySelectorAll('[data-slot="separator"], [data-slot="page-section-boundary"]')].filter((el) => {
				const b = el.getBoundingClientRect();
				return b.height > 0 && getComputedStyle(el).display !== 'none' && b.top >= band.top - 1 && b.bottom <= edge.top + 1;
			});
			return visible.length;
		});
		expect(gap, 'no divider inside the band or before the footer').toBe(0);
	});

	test('fit-first opening, type scale, desktop "click me" annotation, and no badges or toc-pill', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await openThemed(page, DETAIL);
		const anchors = await page.locator('.sections.article-body [data-toc]').evaluateAll((els) => els.map((el) => el.getAttribute('data-toc')));
		expect(anchors[0]).toBe('svc-section-0');
		await expect(page.locator('[data-toc="svc-section-0"] [aria-expanded]')).toHaveCount(0);

		const size = parseFloat(await css(page.getByRole('heading', { level: 1 }), 'font-size'));
		expect(size).toBeGreaterThan(48);
		expect(size).toBeLessThanOrEqual(64.5);
		const subtitle = parseFloat(await css(page.locator('.detail-description'), 'font-size'));
		expect(subtitle).toBeGreaterThan(17.5);
		expect(subtitle).toBeLessThanOrEqual(19.5);

		const opening = await page.evaluate(() => {
			const strip = document.querySelector('[data-testid="station-strip"]')!.getBoundingClientRect();
			const title = document.querySelector('h1')!.getBoundingClientRect();
			const bulk = document.querySelector('.sections-slot')!.getBoundingClientRect();
			const grid = document.querySelector('.service-story-section')!.getBoundingClientRect();
			return { toTitle: title.top - strip.bottom, toStory: grid.top - bulk.bottom };
		});
		expect(opening.toTitle).toBeLessThanOrEqual(76);
		expect(opening.toStory).toBeLessThanOrEqual(140);
		await expect(page.locator('.click-me--desktop [data-testid="hero-dot-annotation"]')).toBeVisible();
		await expect(page.locator('main [data-slot="badge"]')).toHaveCount(0);
		await page.setViewportSize({ width: 390, height: 844 });
		await expect(page.getByTestId('toc-pill')).toHaveCount(0);
	});

	test('phone opening: title, "click me" annotation, and 56px drawing share one row with whole-word wrap', async ({ page }) => {
		const cases = [
			[320, ['en', 'fr', 'es'], DETAIL],
			[390, ['en', 'fr', 'es'], DETAIL],
			[360, ['en'], '/services/analytics-reporting'],
			[412, ['en'], '/services/analytics-reporting'],
			[320, ['en', 'es'], '/services/web-development'],
		] as const;
		for (const [width, locales, path] of cases) {
			for (const locale of locales) {
				await page.setViewportSize({ width, height: 844 });
				await openThemed(page, locale === 'en' ? path : `/${locale}${path}`);
				await page.evaluate(() => document.fonts.ready);
				await expect(page.locator('.click-me--mobile [data-testid="hero-dot-annotation"]')).toBeVisible();
				await expect(page.locator('.click-me--desktop')).toBeHidden();
				const tile = await page.locator('.hero-art [data-testid="service-svg-panel"] [data-slot="svg-icon"]').evaluate((el) => {
					const b = el.getBoundingClientRect();
					return { width: b.width, height: b.height };
				});
				expect(tile.width).toBeCloseTo(56, 0);
				expect(tile.height).toBeCloseTo(56, 0);
				const legibility = await page.evaluate(() => {
					const svg = document.querySelector('.click-me--mobile [data-testid="hero-dot-annotation"]')!;
					const frame = svg.getBoundingClientRect();
					const label = svg.querySelector('g')!.getBoundingClientRect();
					const heading = document.querySelector('h1')!;
					const titleBox = heading.getBoundingClientRect();
					const dot = heading.querySelector('[data-slot="title-dot"]')!;
					const dottedWord = heading.querySelector('[data-slot="dotted-title-word"]')!;
					const wordRange = document.createRange();
					wordRange.selectNodeContents(dottedWord);
					const wordTogether = () => {
						const y = dot.getBoundingClientRect().top;
						const letters = [...wordRange.getClientRects()];
						return letters.length > 0 && letters.every(rect => Math.abs(rect.top - y) <= 1);
					};
					const dotOnTextLine = wordTogether();
					const panel = document.querySelector('.hero-art [data-testid="service-svg-panel"]')!.getBoundingClientRect();
					const center = (b: DOMRect) => b.top + b.height / 2;
					const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
					let wholeWords = true;
					while (walker.nextNode()) for (const match of walker.currentNode.textContent!.matchAll(/\p{L}{2,}/gu)) {
						const range = document.createRange();
						range.setStart(walker.currentNode, match.index!);
						range.setEnd(walker.currentNode, match.index! + match[0].length);
						wholeWords &&= range.getClientRects().length === 1;
					}
					const originalStyle = heading.getAttribute('style');
					heading.style.fontSize = getComputedStyle(heading).fontSize;
					heading.style.inlineSize = `${Math.ceil(dottedWord.getBoundingClientRect().width)}px`;
					walker.currentNode = heading;
					const firstText = walker.nextNode()!;
					const firstLetter = document.createRange();
					firstLetter.setStart(firstText, 0);
					firstLetter.setEnd(firstText, 1);
					const wordWrapsWithDot = wordTogether() && dot.getBoundingClientRect().top > firstLetter.getBoundingClientRect().top + 1;
					if (originalStyle === null) heading.removeAttribute('style');
					else heading.setAttribute('style', originalStyle);
					return {
						wholeWords,
						dotOnTextLine,
						wordWrapsWithDot,
						labelInside: label.left >= frame.left - 1 && label.right <= frame.right + 1 && label.top >= frame.top - 1 && label.bottom <= frame.bottom + 1,
						sameRow: Math.abs(center(titleBox) - center(frame)) <= 1 && Math.abs(center(frame) - center(panel)) <= 1,
						sideBySide: titleBox.right <= frame.left + 1 && frame.right <= panel.left + 1,
					};
				});
				expect(legibility, `${locale} ${path} opening at ${width}px`).toEqual({
					wholeWords: true,
					dotOnTextLine: true,
					wordWrapsWithDot: true,
					labelInside: true,
					sameRow: true,
					sideBySide: true,
				});
				const annotation = page.locator('.click-me--mobile [data-testid="hero-dot-annotation"]');
				expect(await css(annotation, 'pointer-events')).toBe('none');
				const url = page.url();
				await page.locator('.hero-art [data-testid="service-svg-panel"]').click();
				expect(page.url()).toBe(url);
				await expect(page.locator('.hero-art [data-testid="service-svg-panel"]')).toBeVisible();
				expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
			}
		}
	});

	test('under reduced motion the detail drawings stand still and "click me" is hidden', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await openThemed(page, DETAIL);
		const icons = page.locator('[data-testid="service-svg-panel"] [data-slot="svg-icon"]');
		expect(await icons.count()).toBeGreaterThan(0);
		for (const icon of await icons.all()) await expect(icon).toHaveAttribute('data-still', '');
		await expect(page.locator('.click-me--desktop [data-testid="hero-dot-annotation"]')).toBeHidden();
		await page.setViewportSize({ width: 390, height: 844 });
		await expect(page.locator('.click-me--mobile [data-testid="hero-dot-annotation"]')).toBeHidden();
	});

	for (const locale of ['en', 'fr', 'es'] as const) {
		for (const textScale of [1, 2]) {
			test(`${locale} keeps service card titles level with their icons at ${textScale * 100}% text`, async ({ page }) => {
				const prefix = locale === 'en' ? '' : `/${locale}`;
				await page.goto(`${prefix}${DETAIL}`);
				await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
				await page.evaluate(() => document.fonts.ready);
				await page.evaluate((scale) => { document.documentElement.style.fontSize = `${16 * scale}px`; }, textScale);

				const headings = page.locator('.sections').getByRole('heading', { level: 2 });
				expect(await headings.count()).toBeGreaterThan(1);
				for (const heading of await headings.all()) {
					const geometry = await heading.evaluate((element) => {
						const header = element.closest('button') ?? element.parentElement?.parentElement;
						const icon = header?.querySelector('svg');
						const card = element.closest('[data-slot="card"]');
						if (!icon || !card) return null;
						const titleBox = element.getBoundingClientRect();
						const iconBox = icon.getBoundingClientRect();
						return {
							centerDifference: Math.abs(titleBox.top + titleBox.height / 2 - iconBox.top - iconBox.height / 2),
							topInset: titleBox.top - card.getBoundingClientRect().top,
							rootFont: parseFloat(getComputedStyle(document.documentElement).fontSize),
						};
					});
					expect(geometry, 'each section heading has its own card and icon').not.toBeNull();
					expect(geometry!.centerDifference, 'the title and its icon share a row center').toBeLessThanOrEqual(1);
					expect(geometry!.topInset, 'the heading starts near the top of the card').toBeLessThanOrEqual(geometry!.rootFont * 3);
				}
			});
		}
	}
});
