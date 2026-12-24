import { test, expect, type Locator, type Page } from '@playwright/test';
import { blogPosts } from '../../src/lib/content/blog';
import { fixturePost, fixturePostPath } from '../_support/content-fixtures';
import { blockExternalRequests } from '../_support/helpers';
import { DEFAULT_LOCALE } from '../../src/lib/utils/locale';
import type { Locale } from '../../src/lib/types';

test.skip(({ viewport }) => viewport!.width < 1024, 'Desktop composition or viewport-independent.');

const articlePath = fixturePostPath('en');

const box = (locator: Locator) => locator.evaluate(el => {
	const r = el.getBoundingClientRect();
	return { left: r.left, right: r.right, width: r.width, top: r.top, bottom: r.bottom };
});

async function openAt(page: Page, path: string, width: number, height = 900) {
	await page.setViewportSize({ width, height });
	await page.goto(path);
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
	await page.evaluate(() => document.fonts.ready);
}

// Keep a listing-to-detail navigation smoke, selecting a fixture capability rather than a row position.
async function gotoFixturePost(page: Page, locale: Locale = DEFAULT_LOCALE): Promise<string> {
	const target = fixturePostPath(locale);
	await page.goto(locale === DEFAULT_LOCALE ? '/blog' : `/${locale}/blog`);
	const link = page.getByTestId('blog-row')
		.and(page.getByRole('link', { name: fixturePost(locale).title }))
		.and(page.locator(`a[href="${target}"]`));
	await expect(link).toHaveAttribute('href', target);
	await expect(link).toBeVisible();
	await link.click();
	await page.waitForURL(target);
	await expect(page.getByTestId('blog-detail-page')).toBeVisible();
	return target;
}

test.describe('/blog/[slug] detail page content', () => {
	test('listing navigates to a blog detail page with header, body, TOC, and metadata', async ({ page }) => {
		await gotoFixturePost(page);

		await expect(page.getByTestId('blog-detail-page')).toBeVisible();
		await expect(page.getByTestId('blog-detail-header')).toBeVisible();

		const contentZone = page.getByTestId('blog-sections');
		await expect(contentZone).toBeVisible();
		expect(await page.getByTestId('blog-section-body').count()).toBeGreaterThan(0);
		expect((await contentZone.textContent())?.trim().length).toBeGreaterThan(0);

		const tocColumn = page.locator('.context-column');
		await expect(tocColumn).toBeVisible();
		const sectionAnchorCount = await page
			.locator('[data-testid="blog-sections"] [data-toc]:not([data-toc="blog-article"])')
			.count();
		const subHeadingCount = await page
			.locator('[data-testid="blog-section-body"] h3[id], [data-testid="blog-section-body"] h4[id]')
			.count();
		expect(sectionAnchorCount).toBeGreaterThan(0);
		expect(await tocColumn.locator('.toc-item').count()).toBe(sectionAnchorCount + subHeadingCount);

		const metaPanel = page.getByTestId('blog-meta-card');
		await expect(metaPanel).toBeVisible();
		expect(await metaPanel.locator('.meta-list__item dt').count()).toBeGreaterThan(0);
	});
});

test.describe('editorial article frame, title ink, and dividers', () => {
	test.beforeEach(({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport/theme matrix runs once on desktop.');
	});

	test('article titles keep their text and one ink colour in both themes and sizes', async ({ page }) => {
		await blockExternalRequests(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const tools = blogPosts.find(post => post.lang === 'en' && /brain.*tools/i.test(post.title))!;
		await page.goto(`/blog/${tools.slug}`);
		const alternates = await page.locator('link[rel="alternate"][hreflang]').evaluateAll(nodes =>
			nodes.map(node => ({ lang: node.getAttribute('hreflang'), path: new URL((node as HTMLLinkElement).href).pathname })));
		for (const lang of ['en', 'fr', 'es']) {
			const alternate = alternates.find(item => item.lang === lang)!;
			expect(alternate).toBeDefined();
			const post = blogPosts.find(item => item.translationKey === tools.translationKey && item.lang === lang)!;
			for (const width of [390, 1440]) for (const theme of ['dark', 'light']) {
				await page.setViewportSize({ width, height: 900 });
				await page.addInitScript(t => localStorage.setItem('theme', t), theme);
				await page.goto(alternate.path);
				const heading = page.getByRole('heading', { level: 1 });
				await expect(heading).toHaveText(post.title);
				await page.evaluate(() => document.fonts.ready);
				const colours = await heading.evaluate(element =>
					[...element.querySelectorAll('*')].map(child => getComputedStyle(child).color).concat(getComputedStyle(element).color));
				expect(new Set(colours).size).toBe(1);
			}
		}
		const other = blogPosts.find(post => post.lang === 'en' && post.translationKey !== tools.translationKey)!;
		await page.goto(`/blog/${other.slug}`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(other.title);
	});

	test('article stays at its 46rem measure with panels at viewport edges at 1920', async ({ page }) => {
		await openAt(page, articlePath, 1440);
		const narrow = {
			context: await box(page.locator('.context-column')),
			entry: await box(page.locator('.entry-column')),
		};
		await openAt(page, articlePath, 1920);
		const viewport = await page.evaluate(() => document.documentElement.clientWidth);
		const center = await box(page.locator('[data-slot="detail-shell-center"]'));
		const left = await box(page.locator('[data-slot="detail-shell-left"]'));
		const right = await box(page.locator('[data-slot="detail-shell-right"]'));
		const context = await box(page.locator('.context-column'));
		const entry = await box(page.locator('.entry-column'));
		expect(Math.abs(center.width - 736)).toBeLessThanOrEqual(1);
		expect(Math.abs((center.left + center.right) / 2 - viewport / 2)).toBeLessThanOrEqual(1);
		expect(context.width).toBeGreaterThan(narrow.context.width);
		expect(entry.width).toBeGreaterThan(narrow.entry.width);
		expect(Math.abs(context.left - left.left)).toBeLessThanOrEqual(1);
		expect(Math.abs(entry.right - right.right)).toBeLessThanOrEqual(1);
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	});

	test('article header drops edge readouts, uses drawn header line, and draws none before footer', async ({ page }) => {
		await openAt(page, articlePath, 1440);
		const header = page.getByTestId('blog-detail-header');
		await expect(header.locator('.header__edge')).toHaveCount(0);

		const headerRule = page.locator('[data-slot="article-header-boundary"]');
		await expect(headerRule).toHaveCount(1);
		await expect(headerRule.locator('svg')).toBeVisible();
		await expect(headerRule).toHaveClass(/hand-drawn-line/);
		await expect(headerRule).toHaveAttribute('data-stroke-segments', '4');
		const edge = await headerRule.evaluate((el) => {
			const rule = el.getBoundingClientRect();
			const art = el.querySelector('svg')!;
			const ink = art.getBoundingClientRect();
			return {
				ruleHeight: rule.height,
				headerGap: rule.top - el.previousElementSibling!.getBoundingClientRect().bottom,
				bodyGap: el.nextElementSibling!.getBoundingClientRect().top - rule.top,
				inkHeight: ink.height,
				inkOffset: rule.top - ink.top,
				clip: getComputedStyle(art).clipPath,
			};
		});
		expect(edge.ruleHeight).toBe(0);
		expect(edge.headerGap).toBeCloseTo(0, 0);
		expect(edge.bodyGap).toBeCloseTo(0, 0);
		expect(edge.inkHeight).toBe(20);
		expect(edge.inkOffset).toBeCloseTo(10, 0);
		expect(edge.clip).toContain('50%');

		const hazards = await page.locator('main').evaluate(main =>
			[...main.querySelectorAll<HTMLElement>('[data-slot="separator"]:not(.hand-drawn-line)')].filter(el => {
				const style = getComputedStyle(el);
				return el.getClientRects().length > 0 && style.display !== 'none' && style.backgroundImage.includes('repeating-linear-gradient');
			}).length);
		expect(hazards).toBe(0);
		await expect(page.locator('[data-slot="page-section-boundary"]')).toHaveCount(0);

		const geometry = await page.evaluate(() => {
			const sections = [...document.querySelectorAll('[data-slot="page-section"]')];
			const last = sections.at(-1)!.getBoundingClientRect();
			const lines = [...document.querySelectorAll('.hand-drawn-line')].filter(el => el.getClientRects().length > 0);
			return {
				linesBelowLast: lines.filter(el => el.getBoundingClientRect().top >= last.bottom - 1).length,
				lastIsTheEnd: sections.at(-1)!.nextElementSibling === null,
			};
		});
		expect(geometry).toEqual({ linesBelowLast: 0, lastIsTheEnd: true });
	});

	test('places the category metadata card after blog sections and before the entry rail below 1024px', async ({ page }) => {
		for (const width of [390, 768, 1023]) {
			await openAt(page, articlePath, width);
			await expect(page.getByTestId('blog-meta-card')).toBeHidden();
			const sections = page.getByTestId('blog-sections');
			const mobileMeta = page.getByTestId('blog-meta-card-mobile');
			const mobileRail = page.getByTestId('blog-entry-rail-mobile');
			await expect(mobileMeta).toBeVisible();
			await expect(mobileRail).toBeVisible();

			const [sectionsBox, metaBox, railBox] = await Promise.all([
				box(sections),
				box(mobileMeta),
				box(mobileRail),
			]);
			expect(metaBox.top).toBeGreaterThanOrEqual(sectionsBox.bottom - 1);
			expect(railBox.top).toBeGreaterThanOrEqual(metaBox.bottom - 1);
		}

		for (const width of [1024, 1440]) {
			await openAt(page, articlePath, width);
			await expect(page.getByTestId('blog-meta-card')).toBeVisible();
			await expect(page.getByTestId('blog-meta-card-mobile')).toBeHidden();
		}
	});
});
