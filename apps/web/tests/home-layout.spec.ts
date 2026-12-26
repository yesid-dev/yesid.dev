import { test, expect, type Page } from '@playwright/test';
import contract from '../../../contracts/kpis-v1.examples.json' with { type: 'json' };
import { aboutPageContent } from '../src/lib/content/about-page';
import { sentenceCase } from '../src/lib/components/about/about-copy';
import { DEFAULT_LOCALE, resolveLocale } from '../src/lib/utils/locale';
import { AVAILABLE_LOCALES as PUBLISHED_LOCALES } from '../src/lib/utils/locale';
import { blockExternalRequests, nextFrames } from './_support/helpers';

const KPIS = 'https://transit.yesid.dev/api/v1/kpis';
const HOME_SECTIONS = [
	'hero-banner',
	'proof-reel-section',
	'manifesto-section',
	'services-section',
	'home-about-teaser',
	'home-cta-band',
	'closer-section',
];

async function liveTransit(page: Page) {
	const control = { fail: false, hold: false, release: () => {} };
	await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
	await page.route(KPIS, async (route) => {
		if (control.hold) await new Promise<void>((resolve) => { control.release = resolve; });
		if (control.fail) await route.fulfill({ status: 503, body: '' });
		else await route.fulfill({ json: contract.examples[0]!.body });
	});
	return control;
}

test.beforeEach(async ({ page }) => {
	await blockExternalRequests(page);
});

test.describe('Home opening and Transit states', () => {
	test('primary CTA is wired and hero controls accept pointer/touch input', async ({ page, isMobile }) => {
		await liveTransit(page);
		await page.goto('/');
		await expect(page.getByTestId('hero-banner')).toBeVisible();
		const primaryCta = page.getByTestId('hero-cta-project').or(page.getByTestId('hero-cta-contact')).first();
		await expect(primaryCta).toBeVisible();
		expect(await primaryCta.getAttribute('href')).toBeTruthy();

		await expect(page.getByTestId('hero-transit-proof')).toHaveAttribute('data-state', 'live');
		await expect(page.getByTestId('hero-text-container')).toHaveCSS('pointer-events', 'auto');
		for (const id of ['hero-refresh', 'hero-cta-project', 'home-project-case-study']) {
			const target = page.getByTestId('hero-banner').getByTestId(id).first();
			await target.scrollIntoViewIfNeeded();
			const hit = await target.evaluate((el) => {
				const r = el.getBoundingClientRect();
				const found = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
				return found === el || el.contains(found);
			});
			expect(hit, `${id} receives the ${isMobile ? 'tap' : 'click'} at its centre`).toBe(true);
		}
	});

	test('Refresh announces busy, held, and recovered states politely while keeping focus', async ({ page, isMobile }) => {
		const transit = await liveTransit(page);
		await page.goto('/');
		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		const proof = page.getByTestId('hero-transit-proof');
		const state = page.getByTestId('hero-transit-state');
		const announcement = page.getByTestId('hero-transit-announcement');
		const refresh = page.getByTestId('hero-refresh');
		await expect(proof).toHaveAttribute('data-state', 'live');
		await expect(refresh).toHaveAccessibleName('Refresh transitstats.ca data');
		await expect(announcement).toHaveAttribute('aria-live', 'polite');
		expect((await refresh.boundingBox())!.height).toBeGreaterThanOrEqual(44);

		transit.fail = true;
		transit.hold = true;
		await refresh.scrollIntoViewIfNeeded();
		if (isMobile) await refresh.tap();
		else {
			await refresh.focus();
			await page.keyboard.press('Enter');
		}
		await expect(refresh).toHaveAttribute('aria-disabled', 'true');
		await expect(refresh).toHaveAccessibleName('Refreshing transitstats.ca data');
		await expect(proof).toHaveAttribute('aria-busy', 'true');
		if (!isMobile) await expect(refresh).toBeFocused();
		transit.release();
		await expect(proof).toHaveAttribute('aria-busy', 'false');
		await expect(state).toContainText('Could not refresh. Still showing the reading from');
		await expect(announcement).toContainText('Could not refresh.');
		await expect(proof).toHaveAttribute('data-state', 'held');
		if (!isMobile) await expect(refresh).toBeFocused();

		transit.fail = false;
		transit.hold = false;
		if (isMobile) await refresh.tap();
		else await page.keyboard.press('Enter');
		await expect(proof).toHaveAttribute('data-state', 'live');
		await expect(state).toHaveText('Live · updated just now');
		await expect(announcement).toHaveText('transitstats.ca data refreshed, updated just now.');
		await expect(refresh).not.toHaveAttribute('aria-disabled', 'true');
	});

	test('honest Transit states cycle live -> held -> failure -> demo across locales without status dots', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit locale/state cycle runs once on desktop.');
		await page.setViewportSize({ width: 1440, height: 900 });
		for (const locale of ['', 'fr/', 'es/']) {
			await page.unroute(KPIS);
			await page.addInitScript(() =>
				Object.defineProperty(navigator, 'webdriver', { get: () => sessionStorage.getItem('forceDemo') === 'true' }),
			);
			let failing = false;
			await page.route(KPIS, (route) =>
				failing ? route.fulfill({ status: 503, body: '' }) : route.fulfill({ json: contract.examples[1]!.body }),
			);
			await page.goto(`/${locale}`);
			await page.evaluate(() => sessionStorage.removeItem('forceDemo'));
			await page.reload();
			const panel = page.getByTestId('hero-transit-proof');
			await expect(panel).toHaveAttribute('data-state', 'live');
			failing = true;
			await page.getByTestId('hero-refresh').click();
			await expect(panel).toHaveAttribute('data-state', 'held');
			await page.getByTestId('hero-refresh').click();
			await expect(panel).toHaveAttribute('data-state', 'failure');
			await expect(page.getByTestId('hero-transit-card').locator('[data-testid="status-dot"]')).toHaveCount(0);
			await page.evaluate(() => sessionStorage.setItem('forceDemo', 'true'));
			await page.reload();
			await expect(panel).toHaveAttribute('data-state', 'demo');
			await expect(page.getByTestId('hero-transit-card').locator('[data-testid="status-dot"]')).toHaveCount(0);
		}
	});

	test('opening fills desktop viewports without clipping at 100% and 200% zoom, and stacks on phones', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport matrix runs once on desktop.');
		await page.emulateMedia({ reducedMotion: 'reduce' });

		for (const viewport of [
			{ width: 1440, height: 900 },
			{ width: 1280, height: 720 },
			{ width: 1024, height: 640 },
		]) {
			await page.setViewportSize(viewport);
			await page.goto('/');
			await page.evaluate(() => document.fonts.ready);
			for (const scale of ['100%', '200%']) {
				await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, scale);
				await nextFrames(page, 2);
				const geometry = await page.evaluate(() => {
					const hero = document.querySelector('[data-testid="hero-banner"]')!.getBoundingClientRect();
					const card = document.querySelector('[data-testid="hero-transit-card"]')!.getBoundingClientRect();
					return {
						hero: hero.height,
						bottom: hero.bottom + scrollY,
						cardBottom: card.bottom + scrollY,
						cardRight: card.right,
						width: innerWidth,
						overflow: document.documentElement.scrollWidth - innerWidth,
					};
				});
				expect(geometry.hero, `${viewport.width}x${viewport.height} at ${scale}`).toBeGreaterThanOrEqual(viewport.height - 1);
				expect(geometry.cardBottom).toBeLessThanOrEqual(geometry.bottom + 1);
				expect(geometry.cardRight).toBeLessThanOrEqual(geometry.width);
				expect(geometry.overflow).toBeLessThanOrEqual(1);
			}
			await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
		}

		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto('/');
		await page.evaluate(() => document.fonts.ready);
		const lines = await page.getByTestId('hero-heading').evaluate((el) => {
			const range = document.createRange();
			range.selectNodeContents(el);
			return new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top))).size;
		});
		expect(lines).toBeLessThanOrEqual(3);

		// Phones stack the offer above Transit within two screens across locales.
		await page.setViewportSize({ width: 390, height: 844 });
		for (const locale of PUBLISHED_LOCALES) {
			await page.goto(locale === DEFAULT_LOCALE ? '/' : `/${locale}`);
			await page.evaluate(() => document.fonts.ready);
			const geometry = await page.evaluate(() => {
				const hero = document.querySelector('[data-testid="hero-banner"]')!.getBoundingClientRect();
				const text = document.querySelector('.hero-viewport-text')!.getBoundingClientRect();
				const card = document.querySelector('[data-testid="hero-transit-card"]')!.getBoundingClientRect();
				return { hero: hero.height, textBottom: text.bottom, cardTop: card.top, height: innerHeight };
			});
			expect(geometry.cardTop).toBeGreaterThanOrEqual(geometry.textBottom);
			expect(geometry.hero / geometry.height).toBeLessThanOrEqual(2);
		}
	});
});

test.describe('Home section order, rails, boundaries, and About teaser', () => {
	for (const locale of PUBLISHED_LOCALES) {
		test(`${locale}: section order, keyboard boundaries, and About teaser cards match contract`, async ({ page }, testInfo) => {
			test.skip(testInfo.project.name !== 'desktop' && locale !== 'en', 'Full locale sweep runs on desktop; EN also runs on phone/tablet.');
			await page.goto(locale === DEFAULT_LOCALE ? '/' : `/${locale}`);
			const content = page.locator(HOME_SECTIONS.map((id) => `[data-testid="${id}"]`).join(', '));
			await expect(content).toHaveCount(7);
			expect(await content.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')))).toEqual(HOME_SECTIONS);
			const bounds = await content.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
			for (let i = 1; i < bounds.length; i++) {
				expect(bounds[i].top, `${HOME_SECTIONS[i]} follows ${HOME_SECTIONS[i - 1]}`).toBeGreaterThanOrEqual(bounds[i - 1].bottom - 1);
			}
			const titles = page.locator('[data-slot="rail-title"]');
			expect(await titles.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-side')))).toEqual([
				'right', 'left', 'right', 'left',
			]);
			await expect(page.getByTestId('closer-section').locator('[data-construction-prop]')).toHaveCount(4);

			for (let i = 1; i < HOME_SECTIONS.length; i++) {
				const previous = page.getByTestId(HOME_SECTIONS[i - 1]!).locator('a[href], button:not([disabled]), [tabindex="0"]').filter({ visible: true }).last();
				const next = page.getByTestId(HOME_SECTIONS[i]!).locator('a[href], button:not([disabled]), [tabindex="0"]').filter({ visible: true }).first();
				await previous.focus();
				await page.keyboard.press('Tab');
				await expect(next).toBeFocused();
			}

			// Home About teaser reuses About's four shared cards, sentence-case headings, and empty weather.
			const teaser = page.getByTestId('home-about-teaser');
			await teaser.scrollIntoViewIfNeeded();
			await page.evaluate(() => document.fonts.ready);
			await expect(teaser.locator('[data-slot="stop-label"]')).toHaveCount(0);
			for (const id of ['about-languages', 'about-education', 'about-weather', 'about-interests']) {
				await expect(teaser.getByTestId(id)).toHaveCount(1);
			}
			const headings = await teaser.locator('[data-slot="card-heading"]').allTextContents();
			expect(headings).toEqual([
				sentenceCase(resolveLocale(aboutPageContent.stopLabels.clients, locale), locale),
				sentenceCase(resolveLocale(aboutPageContent.stopLabels.stack, locale), locale),
				sentenceCase(resolveLocale(aboutPageContent.cardHeadings.weather, locale), locale),
				sentenceCase(resolveLocale(aboutPageContent.stopLabels.interests, locale), locale),
			]);
			for (const id of ['about-languages', 'about-interests']) {
				const card = teaser.getByTestId(id);
				const geometry = await card.evaluate((node) => {
					const box = node.getBoundingClientRect();
					const heading = node.querySelector('h2')!.getBoundingClientRect();
					const image = (node.querySelector('[data-testid="about-language-flag"]') ?? node.querySelector('button[aria-pressed]'))!.getBoundingClientRect();
					return { box: box.toJSON(), heading: heading.toJSON(), image: image.toJSON() };
				});
				expect(geometry.image.top - geometry.box.top).toBeLessThanOrEqual(3);
				expect(geometry.heading.top).toBeGreaterThanOrEqual(geometry.box.top);
				expect(geometry.heading.bottom).toBeLessThanOrEqual(geometry.box.bottom);
				expect(geometry.heading.bottom).toBeGreaterThan(geometry.image.top);
			}
			const weather = teaser.getByTestId('about-weather');
			await expect(weather.getByRole('heading', { level: 2 })).toHaveText(
				sentenceCase(resolveLocale(aboutPageContent.cardHeadings.weather, locale), locale),
			);
			await expect(weather).not.toContainText('°C');
			await expect(teaser.getByTestId('home-about-more')).toHaveAttribute('href', locale === DEFAULT_LOCALE ? '/about' : `/${locale}/about`);

			if (page.viewportSize()!.width < 640) {
				const order = await teaser.evaluate((node) => {
					const rect = (selector: string) => node.querySelector(selector)!.getBoundingClientRect();
					return {
						bio: rect('.teaser-bio').bottom,
						languages: rect('[data-testid="about-languages"]').top,
						cells: [...node.querySelectorAll('.badge-cell')].map((cell) => cell.getBoundingClientRect().top),
					};
				});
				expect(order.bio).toBeLessThanOrEqual(order.languages);
				expect(order.cells).toEqual([...order.cells].sort((a, b) => a - b));
			}
			expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
		});
	}

	test('About teaser stays centered inside the home measure and clear of the right rail on wide screens', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Wide-screen geometry matrix runs once on desktop.');
		await page.emulateMedia({ reducedMotion: 'reduce' });

		for (const viewport of [
			{ width: 1280, height: 720 },
			{ width: 1440, height: 900 },
			{ width: 1920, height: 1080 },
			{ width: 2560, height: 1440 },
			{ width: 3440, height: 1440 },
		]) {
			await page.setViewportSize(viewport);
			await page.goto('/');
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			await page.evaluate(() => document.fonts.ready);

			const section = page.getByTestId('home-section-about');
			await section.scrollIntoViewIfNeeded();
			const measured = await section.evaluate((el) => {
				const rect = (selector: string) => {
					const b = el.querySelector(selector)!.getBoundingClientRect();
					return { left: b.left, right: b.right, bottom: b.bottom, width: b.width, center: b.left + b.width / 2 };
				};
				const programs = [...el.querySelectorAll('[data-testid="about-education"] .program')];
				const lastProgramBottom = programs.at(-1)!.getBoundingClientRect().bottom;
				return {
					overflow: document.documentElement.scrollWidth - innerWidth,
					layout: rect('[data-slot="rail-title-layout"]'),
					rail: rect('[data-slot="rail-title"]'),
					measure: rect('.home-measure'),
					identity: rect('.teaser-identity'),
					badges: rect('[data-testid="home-about-badges"]'),
					educationBottom: rect('[data-testid="about-education"]').bottom,
					lastProgramBottom,
				};
			});

			const label = `${viewport.width}x${viewport.height}`;
			expect(measured.overflow, `${label}: zero horizontal overflow`).toBeLessThanOrEqual(1);
			expect(Math.abs(measured.identity.center - measured.layout.center), `${label}: identity centered`).toBeLessThanOrEqual(2);
			expect(Math.abs(measured.badges.center - measured.layout.center), `${label}: badges centered`).toBeLessThanOrEqual(2);
			expect(measured.badges.left, `${label}: badges inside measure left`).toBeGreaterThanOrEqual(measured.measure.left - 1);
			expect(measured.badges.right, `${label}: badges inside measure right`).toBeLessThanOrEqual(measured.measure.right + 1);
			expect(measured.badges.right, `${label}: badges clear of right rail`).toBeLessThanOrEqual(measured.rail.left + 1);
			expect(measured.lastProgramBottom, `${label}: education content fits without clipping`).toBeLessThanOrEqual(measured.educationBottom + 1);
		}
	});

	test('rail titles, hand-drawn section boundaries, and responsive fit hold across widths and text scales', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit responsive/rail geometry matrix runs once on desktop.');

		// Desktop rail titles stick below the header pill and alternate right/left/right/left.
		for (const viewport of [
			{ width: 1024, height: 900 },
			{ width: 1440, height: 900 },
		]) {
			await page.setViewportSize(viewport);
			await page.goto('/');
			await page.evaluate(() => document.fonts.ready);
			const titles = page.locator('[data-slot="rail-title"]');
			await expect(titles).toHaveCount(4);
			const pillBottom = await page.locator('header').first().evaluate((el) => (el.querySelector('nav') ?? el).getBoundingClientRect().bottom);
			const types = [];
			for (let i = 0; i < 4; i++) {
				const title = titles.nth(i);
				await title.evaluate((el) => el.closest('[data-slot="page-section"]')!.scrollIntoView({ block: 'start', behavior: 'instant' }));
				await page.evaluate(() => window.scrollBy({ top: 200, behavior: 'instant' }));
				const measured = await title.evaluate((el) => {
					const heading = el.querySelector('h2')!;
					const layout = el.closest('[data-slot="rail-title-layout"]') ?? el.closest('[data-slot="page-section"]')!;
					const content = (layout.querySelector('[data-slot="rail-title-content"]') ?? layout.querySelector('[data-testid="closer-section"]'))!.getBoundingClientRect();
					const style = getComputedStyle(heading);
					return {
						side: el.getAttribute('data-side'),
						type: { font: style.fontFamily, weight: style.fontWeight, writing: style.writingMode },
						title: heading.getBoundingClientRect().toJSON(),
						content: content.toJSON(),
						layout: layout.getBoundingClientRect().toJSON(),
						section: el.closest('[data-slot="page-section"]')!.getBoundingClientRect().toJSON(),
						centred: Boolean(el.closest('[data-slot="rail-title-layout"]')),
					};
				});
				expect(measured.type.writing).toBe('vertical-rl');
				if (measured.side === 'left') expect(measured.title.right).toBeLessThanOrEqual(measured.content.left + 1);
				else expect(measured.title.left).toBeGreaterThanOrEqual(measured.content.right - 1);
				if (measured.centred) {
					expect(Math.abs(measured.content.left - measured.layout.left - (measured.layout.right - measured.content.right))).toBeLessThanOrEqual(2);
				}
				if (i < 3) expect(measured.section.top).toBeLessThan(pillBottom);
				if (measured.section.top < pillBottom) expect(measured.title.top).toBeGreaterThanOrEqual(pillBottom - 1);
				expect(measured.title.bottom).toBeLessThanOrEqual(viewport.height);
				types.push(measured.type);
			}
			for (const t of types) expect(t).toEqual(types[0]);
		}

		// Below 1024px rail titles read horizontally; section boundaries strictly alternate with no divider before footer.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		for (const width of [390, 768, 1440]) {
			await page.setViewportSize({ width, height: 900 });
			await page.goto('/');
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			if (width < 1024) {
				for (const title of await page.locator('[data-slot="rail-title"] h2').all()) {
					await expect(title).toHaveCSS('writing-mode', 'horizontal-tb');
				}
			}
			const home = page.getByTestId('home-sections');
			await expect(home.locator(':scope > [data-slot="page-section"]')).toHaveCount(7);
			await expect(home.locator(':scope > [data-slot="page-section-boundary"]')).toHaveCount(6);
			const layout = await home.evaluate((node) => ({
				children: [...node.children].map((child) => ({
					slot: child.getAttribute('data-slot'),
					variant: child.getAttribute('data-variant'),
					box: child.getBoundingClientRect().toJSON(),
				})),
				footerTop: document.querySelector('footer')!.getBoundingClientRect().top,
				width: innerWidth,
			}));
			layout.children.forEach((child, i) => {
				expect(child.slot).toBe(i % 2 === 0 ? 'page-section' : 'page-section-boundary');
				if (child.slot === 'page-section-boundary') {
					expect(child.variant).toBe('hand-drawn');
					expect(Math.abs(child.box.width - layout.width)).toBeLessThanOrEqual(20);
				}
			});
			expect(layout.footerTop - layout.children.at(-1)!.box.bottom).toBeLessThanOrEqual(1);
			await expect(page.locator('main [data-slot="separator"]:not([data-variant="hand-drawn"])').filter({ visible: true })).toHaveCount(0);
		}

		// Service cards and CTAs fit cleanly at 320px/390px/1024px/1440px and 200% zoom across locales/routes.
		for (const [width, locale, text, route] of [
			[320, 'en', 100, ''],
			[320, 'fr', 200, ''],
			[390, 'es', 200, '/services'],
			[1024, 'fr', 200, ''],
			[1440, 'en', 100, '/services'],
		] as const) {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route || '/'}`);
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			await page.locator('html').evaluate((el, size) => { el.style.fontSize = `${size}%`; }, text);
			await page.evaluate(() => document.fonts.ready);
			const cards = page.locator('.service-card');
			await expect(cards).toHaveCount(4);
			for (const card of await cards.all()) {
				await expect(card.locator('.service-description')).toBeVisible();
				await expect(card.getByRole('link')).toBeVisible();
				expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
			}
			expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
			if (!route && text === 100) {
				await expect(page.locator('.services-grid h3')).toHaveCount(4);
				for (const id of ['hero-cta-contact', 'home-cta-band-booking']) {
					const button = page.getByTestId(id);
					for (const state of ['default', 'hover', 'focus'] as const) {
						if (state === 'hover') await button.hover();
						if (state === 'focus') await button.focus();
						const fill = await button.evaluate((el) => {
							const s = getComputedStyle(el);
							return { color: s.backgroundColor, image: s.backgroundImage, h: el.getBoundingClientRect().height };
						});
						expect(fill.color).toMatch(/^rgb\(/);
						expect(fill.image).toBe('none');
						expect(fill.h).toBeGreaterThanOrEqual(44);
					}
				}
			} else if (route && text === 100) {
				await expect(page.locator('.service-card h2')).toHaveCount(4);
				const padding = await page.locator('[data-testid^="service-deep-dive-"]').evaluateAll((buttons) =>
					buttons.map((button) => {
						const style = getComputedStyle(button);
						return [style.paddingTop, style.paddingBottom];
					}),
				);
				expect(padding).toEqual(Array.from({ length: 4 }, () => ['12px', '12px']));
			}
		}
	});
});

test.describe('Home interactions, animation inventory, and CMS delimiter', () => {
	test('service illustrations keep keyboard/touch morph action and disable under reduced motion', async ({ page, isMobile }) => {
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.goto('/');
		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		const card = page.locator('.service-card').first();
		const panel = card.locator('[data-testid="service-svg-panel"]:visible');
		await panel.scrollIntoViewIfNeeded();
		await expect(panel).toHaveRole('button');
		await expect(panel).toHaveAccessibleName(/illustration/i);
		await expect(panel).toBeEnabled();
		const distinctShapes = () =>
			panel.locator('svg').evaluate((svg) => new Set([...svg.querySelectorAll('path')].map((p) => p.getAttribute('d'))).size);
		if (isMobile) await panel.tap();
		else {
			await panel.focus();
			await page.keyboard.press('Enter');
		}
		await expect.poll(distinctShapes).toBe(1);
		expect(new URL(page.url()).pathname).toBe('/');
		if (isMobile) await panel.tap();
		else await page.keyboard.press('Enter');
		await expect.poll(distinctShapes).toBeGreaterThan(1);

		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		for (const p of await page.locator('[data-testid="service-svg-panel"]:visible').all()) {
			await expect(p).toBeDisabled();
		}
	});

	test('home service card body navigates while selected text remains reading', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		const card = page.locator('.service-card').first();
		const description = card.locator('.service-description');
		await description.scrollIntoViewIfNeeded();
		await description.evaluate((el) => {
			const range = document.createRange();
			range.selectNodeContents(el);
			getSelection()!.removeAllRanges();
			getSelection()!.addRange(range);
			el.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));
		});
		expect(new URL(page.url()).pathname).toBe('/');
		await page.evaluate(() => getSelection()!.removeAllRanges());
		const destination = await card.getByRole('link').getAttribute('href');
		await description.click();
		await expect.poll(() => new URL(page.url()).pathname).toBe(destination);
	});

	test('home cards lift 1px on hover with no shadow in both themes @theme', async ({ page, isMobile }) => {
		test.skip(isMobile, 'Hover on pointer projects.');
		await page.goto('/');
		for (const card of [
			page.getByTestId('proof-card').first(),
			page.getByTestId('hero-transit-card'),
			page.locator('.service-card').first(),
		]) {
			await card.scrollIntoViewIfNeeded();
			await page.mouse.move(0, 0);
			const read = () =>
				card.evaluate((el) => {
					const s = getComputedStyle(el);
					return { transform: s.transform, border: s.borderTopColor, shadow: s.boxShadow };
				});
			await expect.poll(async () => (await read()).transform).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
			const before = await read();
			await card.hover({ position: { x: 20, y: 20 } });
			await expect.poll(async () => (await read()).transform).toBe('matrix(1, 0, 0, 1, 0, -1)');
			const after = await read();
			expect(after.border).not.toBe(before.border);
			expect(after.shadow).toBe(before.shadow);
			expect(after.shadow === 'none' || after.shadow.includes('inset')).toBe(true);
		}
	});

	test('home animation inventory respects reduced motion and removal boundary', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Animation inventory check runs once on desktop.');
		await page.goto('/');
		const inventory = await page.evaluate(() =>
			document
				.getAnimations()
				.filter((a) => a.effect?.getTiming().iterations === Infinity)
				.map((a) => (a as CSSAnimation).animationName),
		);
		expect(inventory.filter((name) => /hero-dot|blink|typewriter/.test(name))).toEqual([]);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await expect
			.poll(() =>
				page.evaluate(
					() =>
						document.getAnimations().filter(
							(a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity,
						).length,
				),
			)
			.toBe(0);
	});

	test('CMS delimiter renders through BlockRenderer with one thematic break and no spacing', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'CMS block check runs once on desktop.');
		let injected = false;
		await page.route('**/__data.json*', async (route) => {
			const response = await route.fetch();
			const payload = await response.json();
			for (const node of payload.nodes ?? []) {
				const data = node?.data;
				if (!Array.isArray(data)) continue;
				for (const row of data) {
					if (!row || typeof row !== 'object' || row.blocks === undefined) continue;
					const blocks = data[row.blocks];
					if (!Array.isArray(blocks)) continue;
					const ref = (value: unknown) => data.push(value) - 1;
					const id = ref('delimiter-proof');
					const type = ref('delimiter');
					const empty = ref({});
					blocks.push(ref({ id, type, data: empty }));
					injected = true;
					break;
				}
			}
			await route.fulfill({ response, json: payload });
		});
		await page.goto('/fr/contact');
		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		await page.evaluate(() => {
			const a = document.createElement('a');
			a.href = '/fr/blog/chacun-a-droit-a-un-peu-de-puissance-de-calcul';
			a.textContent = 'Delimiter test article';
			document.body.append(a);
			a.click();
		});
		const delimiter = page.locator('.delimiter');
		await expect(delimiter).toBeVisible();
		expect(injected).toBe(true);
		await expect(delimiter).toHaveRole('separator');
		await expect(delimiter.locator('[data-variant="hand-drawn"]')).toHaveAttribute('aria-hidden', 'true');
		await expect(delimiter.locator('svg')).toBeVisible();
		expect(
			await delimiter.evaluate((el) => {
				const s = getComputedStyle(el);
				return [s.marginTop, s.marginBottom, s.paddingTop, s.paddingBottom];
			}),
		).toEqual(['0px', '0px', '0px', '0px']);
		await expect(page.getByRole('separator')).toHaveCount(1);
	});
});
