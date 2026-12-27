import { expect, test, type Locator } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { aboutPageContent } from '../src/lib/content/about-page';
import { sitePages } from '../src/lib/content/site-pages';
import { DEFAULT_LOCALE } from '../src/lib/utils/locale';
import { AVAILABLE_LOCALES as PUBLISHED_LOCALES } from '../src/lib/utils/locale';
import { blockExternalRequests, nextFrames, wcagContrastRatio } from './_support/helpers';
import { fixturePostPath, fixtureProject, fixtureService } from './_support/content-fixtures';

const localized = (path: string, locale: string) =>
	locale === DEFAULT_LOCALE ? path : `/${locale}${path === '/' ? '' : path}`;

test('home page renders hero and mobile-shaped viewport meta on every device profile', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('[data-testid="hero-banner"]')).toBeVisible();
	const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute('content');
	expect(viewportMeta).toContain('width=device-width');
	expect(viewportMeta).toContain('initial-scale=1');
	expect(viewportMeta).toContain('viewport-fit=cover');
	await expect(page.getByTestId('footer')).toHaveCSS('text-wrap', 'pretty');
});

test.describe('Core routes, redirects, and localized 404s', () => {
	test.skip(({ viewport }) => viewport!.width < 1024, 'Viewport-independent route checks run on desktop.');

	for (const { path } of sitePages) {
		for (const locale of PUBLISHED_LOCALES) {
			const url = localized(path, locale);
			test(`${url} renders without hydration errors`, async ({ page }) => {
				const errors: string[] = [];
				page.on('console', (message) => {
					if (message.type() === 'error') errors.push(message.text());
				});
				page.on('pageerror', (error) => errors.push(error.message));

				const response = await page.goto(url, { waitUntil: 'load' });
				expect(response?.status()).toBe(200);
				await expect(page.getByTestId('footer')).toBeVisible();
				expect(errors).toEqual([]);
			});
		}
	}

	for (const [path, location] of [
		['/tech-stack', '/services'],
		['/fr/tech-stack', '/fr/services'],
	] as const) {
		test(`${path} permanently redirects to ${location}`, async ({ request }) => {
			const response = await request.get(path, { maxRedirects: 0 });
			expect(response.status()).toBe(301);
			expect(response.headers()['location']).toBe(location);
		});
	}

	test('hydration respects CSP across every page template', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'CSP hydration check runs once on desktop.');
		await blockExternalRequests(page);
		await page.addInitScript(() => {
			const violations: object[] = [];
			Object.assign(window, { cspViolations: violations });
			document.addEventListener('securitypolicyviolation', (event) =>
				violations.push({
					blocked: event.blockedURI,
					directive: event.violatedDirective,
					source: event.sourceFile,
				}),
			);
		});
		const templateRoutes = [
			'/',
			'/about',
			'/contact',
			'/services',
			`/services/${fixtureService.id}`,
			'/projects',
			`/projects/${fixtureProject.slug}`,
			'/blog',
			fixturePostPath('en'),
			'/legal/privacy',
		];
		for (const path of templateRoutes) {
			await page.goto(path);
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			expect(
				await page.locator('meta[http-equiv="content-security-policy"]').getAttribute('content'),
				path,
			).not.toContain("'unsafe-eval'");
			await nextFrames(page, 2);
			expect(await page.evaluate(() => Reflect.get(window, 'cspViolations')), path).toEqual([]);
		}
	});

	test('unknown and unpublished routes return localized 404s, clean topics, and graceful weather absence', async ({ page }) => {
		await blockExternalRequests(page);
		await page.route('**/api/weather*', (route) => route.fulfill({ status: 503, body: 'null' }));

		const deRes = await page.goto('/de/about');
		expect(deRes?.status()).toBe(404);
		await expect(page.getByTestId('error-label')).toBeVisible();

		for (const locale of PUBLISHED_LOCALES) {
			const prefix = locale === 'en' ? '' : `/${locale}`;
			await page.goto(`${prefix}/about`);
			await expect(page.getByTestId('about-cta-button')).toHaveAttribute('href', `${prefix}/contact`);
			await expect(page.getByTestId('about-weather').getByText('-', { exact: true })).toHaveCount(0);

			if (locale !== 'en') {
				await page.goto(`${prefix}/blog`);
				await expect(page.getByTestId('blog-topic-tags').first()).not.toContainText(
					/systems-thinking|ai-assisted-development|personal-story/,
				);
			}

			const response = await page.goto(`${prefix}/nonexistent-route-xyz`);
			expect(response?.status()).toBe(404);
			await expect(page.locator('html')).toHaveAttribute('lang', locale);
			const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
			expect(canonical).toContain('https://yesid.dev');
			if (locale === 'en') expect(canonical).not.toContain('/fr');
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(
				{ en: 'Page not found', fr: 'Page introuvable', es: 'Página no encontrada' }[locale],
			);
			for (const link of await page.getByTestId('error-suggestion-link').all()) {
				await expect(link).toHaveAttribute('href', new RegExp(`^${prefix}/`));
			}
		}
	});

	async function effectiveColors(text: Locator, base: Locator) {
		const bg = await base.evaluate((node) => getComputedStyle(node).backgroundColor);
		return text.evaluate((node, background) => {
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = 1;
			const ctx = canvas.getContext('2d')!;
			const toRgb = () => {
				const d = ctx.getImageData(0, 0, 1, 1).data;
				return `rgb(${d[0]}, ${d[1]}, ${d[2]})`;
			};
			ctx.fillStyle = background;
			ctx.fillRect(0, 0, 1, 1);
			ctx.fillStyle = getComputedStyle(node).backgroundColor;
			ctx.fillRect(0, 0, 1, 1);
			const surface = toRgb();
			ctx.fillStyle = getComputedStyle(node).color;
			ctx.fillRect(0, 0, 1, 1);
			return { fg: toRgb(), bg: surface };
		}, bg);
	}

	test('meaningful small text on home and about stays >=12px with >=4.5:1 contrast across themes', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit width/theme contrast sweep runs once on desktop.');
		await blockExternalRequests(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });

		for (const width of [390, 1440]) {
			await page.setViewportSize({ width, height: 900 });
			for (const theme of ['dark', 'light'] as const) {
				await page.goto('/');
				await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
				const manifesto = page.getByTestId('manifesto-section');
				await manifesto.scrollIntoViewIfNeeded();
				for (const edge of ['left', 'right', 'top', 'bottom']) {
					await expect(page.getByTestId(`manifesto-edge-${edge}`)).toHaveAttribute('aria-hidden', 'true');
				}
				for (const link of await page.getByTestId('manifesto-pill').all()) {
					const size = await link.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
					const { fg, bg } = await effectiveColors(link, manifesto);
					expect(size).toBeGreaterThanOrEqual(12);
					expect(wcagContrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
					await expect(link).toHaveAccessibleName(/\S/);
					await link.focus();
					await page.keyboard.press('Tab');
					await page.keyboard.press('Shift+Tab');
					await expect(link).toBeFocused();
					expect(await link.evaluate((node) => getComputedStyle(node).outlineStyle)).not.toBe('none');
				}
				expect((await new AxeBuilder({ page }).withRules(['aria-hidden-focus']).analyze()).violations).toEqual([]);

				await page.goto('/about');
				await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
				const interests = page.getByTestId('about-interests');
				await interests.scrollIntoViewIfNeeded();
				for (const name of ['Harrison Keely · CC BY 4.0', 'NASA']) {
					const item = aboutPageContent.interests.find((i) => i.id === (name === 'NASA' ? 'space' : 'transit'))!;
					await interests.getByRole('button', { name: item.label.en, exact: true }).click();
					await interests.getByTestId('interest-credit-trigger').click();
					const popover = page.getByTestId('interest-credit-box');
					const credit = popover.getByText(name, { exact: true });
					await expect(credit).toBeVisible();
					const size = await credit.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
					const { fg, bg } = await effectiveColors(credit, popover);
					expect(size).toBeGreaterThanOrEqual(12);
					expect(wcagContrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
					await page.keyboard.press('Escape');
				}
				expect((await new AxeBuilder({ page }).withRules(['aria-hidden-focus']).analyze()).violations).toEqual([]);
			}
		}
	});
});
