import { test, expect, type Locator, type Page } from '@playwright/test';
import { AVAILABLE_LOCALES as PUBLISHED_LOCALES, DEFAULT_LOCALE } from '../../src/lib/utils/locale';
import { compositedContrast } from '../_support/helpers';
import { tokenPx } from '../_support/token-color';

const THEMES = ['dark', 'light'] as const;
const LISTING = '/services';
const listing = (locale: string) => (locale === DEFAULT_LOCALE ? LISTING : `/${locale}${LISTING}`);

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

for (const path of [LISTING, '/services/web-development']) {
	test(`${path}: swiping blocks station activation until the guard resets`, async ({ page }) => {
		test.skip(test.info().project.name !== 'phone', 'Touch strip hit-testing.');
		await page.goto(path);
		const rail = page.locator('.station-tabs');
		const target = page.getByTestId('station-tab-data-pipeline');
		await expect(target).toBeVisible();
		if (path.startsWith('/services/')) {
			await expect(page.getByTestId('sections-toggle').filter({ visible: true }).first()).toBeEnabled();
		}
		const bounds = (await target.boundingBox())!;
		await rail.evaluate((element) => {
			const touch = (x: number) => new Touch({ identifier: 1, target: element, clientX: x, clientY: 110 });
			element.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(250)], bubbles: true }));
			element.dispatchEvent(new TouchEvent('touchmove', { touches: [touch(150)], bubbles: true }));
		});
		await expect(target).toHaveCSS('pointer-events', 'none');
		await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
		await expect(page).toHaveURL(new RegExp(`${path}$`));
		await rail.evaluate((element) => element.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true })));
		await expect(target).toHaveCSS('pointer-events', 'auto');
		await target.click();
		await expect(page).toHaveURL(path === LISTING ? /station=data-pipeline/ : /\/services\/data-pipeline$/);
	});
}

test('services page loads + service card is visible', async ({ page }) => {
	await page.goto(LISTING);
	await expect(page.locator('[data-testid="service-listing-page"]')).toBeVisible();
	const firstServiceLink = page.locator('a[href^="/services/"]').filter({ visible: true }).first();
	await expect(firstServiceLink).toBeVisible();
});

test('station tab clicks land every service card below the tabs', async ({ page }) => {
	test.skip(test.info().project.name !== 'phone', '375px geometry contract');
	await page.goto(LISTING);
	await expect(page.locator('[data-testid="service-listing-page"]')).toBeVisible();
	await page.evaluate(async () => {
		await document.fonts.ready;
	});

	const tabsBar = page.locator('[data-testid="service-listing-page"] > .tabs-bar');
	const stripGeometry = await tabsBar.evaluate((element) => ({
		rendered: element.getBoundingClientRect().height,
		target: Number.parseFloat(getComputedStyle(element).getPropertyValue('--strip-h')),
	}));
	expect(Math.abs(stripGeometry.rendered - stripGeometry.target)).toBeLessThanOrEqual(1);

	const stationIds = await page
		.locator('[data-testid^="station-tab-"]')
		.evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute('data-testid')!.slice('station-tab-'.length)));
	const clickOrder = [...stationIds.slice(1), stationIds[0]!];

	for (const stationId of clickOrder) {
		await page.getByTestId(`station-tab-${stationId}`).click();
		await expect(page).toHaveURL(new RegExp(`[?&]station=${stationId}(?:&|$)`));
		await expect
			.poll(
				() =>
					page.evaluate((id) => {
						const card = document.querySelector<HTMLElement>(`#service-${id}`)!;
						const tabs = document.querySelector<HTMLElement>(
							'[data-testid="service-listing-page"] > .tabs-bar',
						)!;
						const cardTop = card.getBoundingClientRect().top;
						return (
							cardTop >= tabs.getBoundingClientRect().bottom &&
							cardTop <= Number.parseFloat(getComputedStyle(card).scrollMarginTop) + 1
						);
					}, stationId),
				{ timeout: 10_000 },
			)
			.toBe(true);

		await page.evaluate(async (id) => {
			const card = document.querySelector<HTMLElement>(`#service-${id}`)!;
			let previousScrollY = window.scrollY;
			let previousCardTop = card.getBoundingClientRect().top;
			let stableForMs = 0;
			const deadline = performance.now() + 10_000;

			while (stableForMs < 250) {
				await new Promise((resolve) => setTimeout(resolve, 50));
				const scrollY = window.scrollY;
				const cardTop = card.getBoundingClientRect().top;
				if (
					Math.abs(scrollY - previousScrollY) <= 0.1 &&
					Math.abs(cardTop - previousCardTop) <= 0.1
				) {
					stableForMs += 50;
				} else {
					stableForMs = 0;
				}
				previousScrollY = scrollY;
				previousCardTop = cardTop;
				if (performance.now() > deadline) {
					throw new Error(`Scroll did not settle for station ${id}`);
				}
			}
		}, stationId);

		const landing = await page.evaluate((id) => {
			const card = document.querySelector<HTMLElement>(`#service-${id}`)!;
			const tabs = document.querySelector<HTMLElement>(
				'[data-testid="service-listing-page"] > .tabs-bar',
			)!;
			return {
				cardTop: card.getBoundingClientRect().top,
				tabsBottom: tabs.getBoundingClientRect().bottom,
				scrollMarginTop: Number.parseFloat(getComputedStyle(card).scrollMarginTop),
			};
		}, stationId);
		expect(landing.cardTop).toBeGreaterThanOrEqual(landing.tabsBottom);
		expect(landing.cardTop).toBeLessThanOrEqual(landing.scrollMarginTop + 1);
	}
});

for (const locale of PUBLISHED_LOCALES) {
	test(`${locale}: on phones each service title precedes the icon in the same row`, async ({ page, isMobile }) => {
		test.skip(!isMobile, 'phone layout');
		await page.goto(listing(locale));
		await page.evaluate(() => document.fonts.ready);
		const [heading, display] = [await tokenPx(page, '--text-heading'), await tokenPx(page, '--text-display')];
		const cards = page.locator('[data-testid^="service-card-"]');
		expect(await cards.count()).toBeGreaterThan(0);
		for (const card of await cards.all()) {
			const title = card.getByRole('heading', { level: 2 });
			const icon = card.getByTestId('service-svg-panel').filter({ visible: true });
			const [titleBox, iconBox] = [(await title.boundingBox())!, (await icon.boundingBox())!];
			expect(Math.abs(titleBox.y + titleBox.height / 2 - (iconBox.y + iconBox.height / 2))).toBeLessThanOrEqual(1);
			expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(iconBox.x);
			expect(await title.evaluate((el, panel) => Boolean(el.compareDocumentPosition(panel!) & Node.DOCUMENT_POSITION_FOLLOWING), await icon.elementHandle()), 'the title is read before the icon').toBe(true);
			expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth), 'the title wraps inside its column').toBe(true);
			const size = await title.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
			expect(size).toBeGreaterThan(heading);
			expect(size).toBeLessThan(display);
		}
	});
}

for (const locale of PUBLISHED_LOCALES) {
	test(`${locale}: service titles read at reading size and the first card starts below the strip`, async ({ page }) => {
		await page.goto(listing(locale));
		await page.evaluate(() => document.fonts.ready);
		const title = await tokenPx(page, '--text-title');
		for (const heading of await page.locator('[data-testid^="service-card-"]').getByRole('heading', { level: 2 }).all()) {
			expect(await heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeLessThanOrEqual(title + 0.5);
		}
		const strip = (await page.getByTestId('station-strip').boundingBox())!;
		const first = (await page.locator('[data-testid^="service-card-"]').first().boundingBox())!;
		expect(first.y, 'the first card never sits under the strip').toBeGreaterThanOrEqual(strip.y + strip.height);
	});
}

test.describe('services listing explicit viewport, strip, hover, and rail contracts', () => {
	test.beforeEach(({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport/theme matrix runs once on desktop.');
	});

	for (const locale of ['', '/fr', '/es']) {
		test(`long stations track forward and reverse without rewriting the URL: ${locale || 'en'}`, async ({ page }) => {
			await page.setViewportSize({ width: 1366, height: 600 });
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await page.goto(`${locale}/services?fixture=retained`);
			await expect(page.locator('[data-testid="service-listing-page"]')).toBeVisible();
			const ids = await page.locator('[data-testid^="service-card-"]').evaluateAll((cards) =>
				cards.map((card) => {
					(card as HTMLElement).style.minHeight = '1800px';
					return card.id.slice('service-'.length);
				}),
			);
			expect(ids.length).toBeGreaterThan(1);
			for (let cycle = 0; cycle < 3; cycle++) {
				for (const id of [...ids, ...ids.slice().reverse()]) {
					await page
						.locator(`#service-${id}`)
						.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 160));
					await expect(page.getByTestId(`station-tab-${id}`)).toHaveAttribute('aria-current', 'true');
					expect(new URL(page.url()).search).toBe('?fixture=retained');
				}
			}
		});
	}

	for (const width of [1024, 1366]) {
		test(`long service content remains inside its card at ${width}x600`, async ({ page }) => {
			await page.setViewportSize({ width, height: 600 });
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await page.goto('/fr/services');
			const item = page.locator('[data-testid^="service-card-"]').first();
			await expect(item.locator('.service-description')).toBeVisible();
			await item.locator('.service-description').evaluate((el) => {
				el.textContent = 'Un service avec une description détaillée et des exigences variables. '.repeat(24);
			});
			const bounds = await item.evaluate((el) => {
				const card = el.querySelector('[data-slot="card"]')!.getBoundingClientRect();
				const text = el.querySelector('.service-body')!.getBoundingClientRect();
				const next = el.nextElementSibling?.getBoundingClientRect();
				return { cardBottom: card.bottom, textBottom: text.bottom, cardTop: card.top, textTop: text.top, nextTop: next?.top ?? Infinity };
			});
			expect(bounds.textBottom, 'content stays inside its card').toBeLessThanOrEqual(bounds.cardBottom + 1);
			expect(bounds.textTop).toBeGreaterThanOrEqual(bounds.cardTop);
			expect(bounds.cardBottom, 'the card never overlaps the next service').toBeLessThanOrEqual(bounds.nextTop);
		});
	}

	test('station activation follows a short viewport resize and cleared deep link', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1366, height: 600 });
		await page.goto(LISTING);
		const tabs = page.locator('[data-testid^="station-tab-"]');
		await expect(tabs.first()).toBeVisible();
		const id = (await tabs.nth(1).getAttribute('data-testid'))!.slice('station-tab-'.length);
		await page.setViewportSize({ width: 683, height: 300 });
		await expect(async () => {
			await tabs.nth(1).press('Enter');
			await expect(page).toHaveURL(new RegExp(`station=${id}`), { timeout: 1000 });
		}).toPass();
		await expect(page.getByTestId(`station-tab-${id}`)).toHaveAttribute('aria-current', 'true');
		await page.reload();
		await expect(page.getByTestId(`station-tab-${id}`)).toHaveAttribute('aria-current', 'true');
		await page.setViewportSize({ width: 1024, height: 600 });
		await page
			.locator(`#service-${id}`)
			.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + scrollY));
		await expect(page.getByTestId(`station-tab-${id}`)).toHaveAttribute('aria-current', 'true');
	});

	for (const theme of THEMES) {
		test(`listing ${theme}: orange strip reaches window top behind a legible pill`, async ({ page }) => {
			for (const width of [390, 1440]) {
				await page.setViewportSize({ width, height: 900 });
				await openThemed(page, LISTING, theme);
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

	test('sticky strip is a named list of in-page jumps focusing target title below strip', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await openThemed(page, LISTING);
		const nav = page.getByRole('navigation', { name: 'Services on this page' });
		await expect(nav.getByRole('link')).toHaveCount(4);
		await expect(page.getByRole('tab')).toHaveCount(0);
		await expect(nav.locator('[aria-current]')).toHaveCount(1);
		for (const link of await nav.getByRole('link').all()) await expect(link).toHaveAttribute('href', /^#service-/);

		const strip = page.getByTestId('station-strip');
		const before = (await strip.boundingBox())!;
		await page.evaluate(() => window.scrollTo(0, 900));
		await expect.poll(async () => (await strip.boundingBox())!.y).toBe(before.y);

		await nav.getByTestId('station-tab-analytics-reporting').click();
		await expect(page).toHaveURL(/station=analytics-reporting/);
		await expect(nav.getByTestId('station-tab-analytics-reporting')).toHaveAttribute('aria-current', 'true');
		await expect(page.locator('#svc-title-analytics-reporting')).toBeFocused();
		const stripBox = (await strip.boundingBox())!;
		await expect
			.poll(
				async () => (await page.locator('#svc-title-analytics-reporting').boundingBox())!.y,
				{ message: 'the focused title lands below the sticky strip' },
			)
			.toBeGreaterThanOrEqual(stripBox.y + stripBox.height);
	});

	test('"Services." is the rotated, sticky left rail title on desktop and reads across on phones', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await openThemed(page, LISTING);
		const title = page.getByRole('heading', { level: 1 });
		await expect(title).toHaveText('Services.');
		expect(await css(title, 'writing-mode')).toBe('vertical-rl');
		const firstCard = page.locator('[data-testid^="service-card-"] [data-slot="card"]').first();
		expect((await title.boundingBox())!.x + (await title.boundingBox())!.width).toBeLessThanOrEqual((await firstCard.boundingBox())!.x);
		await page.evaluate(() => window.scrollTo(0, 700));
		await expect.poll(async () => {
			const box = (await title.boundingBox())!;
			const strip = (await page.getByTestId('station-strip').boundingBox())!;
			return box.y >= strip.y + strip.height && box.y + box.height <= 900;
		}, { message: 'the rail title stays in view below the strip' }).toBe(true);

		await page.setViewportSize({ width: 390, height: 844 });
		await page.evaluate(() => window.scrollTo(0, 0));
		await expect.poll(() => css(title, 'writing-mode')).toBe('horizontal-tb');
		expect((await title.boundingBox())!.y + (await title.boundingBox())!.height).toBeLessThanOrEqual((await firstCard.boundingBox())!.y);
	});

	for (const theme of THEMES) {
		test(`${theme}: service card lifts 1px with its edge lit, without glow or shadow`, async ({ page }) => {
			await page.setViewportSize({ width: 1440, height: 900 });
			await openThemed(page, LISTING, theme);
			const item = page.getByTestId('service-card-data-pipeline');
			const card = item.locator('[data-slot="card"]');
			await item.scrollIntoViewIfNeeded();
			await page.mouse.move(0, 0);
			const read = () => card.evaluate((el) => {
				const s = getComputedStyle(el);
				return { transform: s.transform, border: s.borderTopColor, shadow: s.boxShadow, filter: s.filter };
			});
			await expect.poll(async () => (await read()).transform).toBe('none');
			const before = await read();
			await item.locator('.service-description').hover();
			await expect.poll(async () => (await read()).transform).toBe('matrix(1, 0, 0, 1, 0, -1)');
			const after = await read();
			expect(after.border).not.toBe(before.border);
			expect(after.shadow).toBe(before.shadow);
			expect(after.shadow === 'none' || after.shadow.includes('inset')).toBe(true);
			expect(after.filter).toBe('none');
		});
	}

	test('whole card leads to its service while SVG panel tap stays on listing', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await openThemed(page, LISTING);
		const item = page.getByTestId('service-card-data-pipeline');
		await item.locator('.card-art [data-testid="service-svg-panel"]').click();
		await expect(page).toHaveURL(/\/services(\?.*)?$/);
		await expect(item.getByRole('link')).toHaveCount(1);
		await item.locator('.service-description').click();
		await expect(page).toHaveURL(/\/services\/data-pipeline$/);
		await expect(page.getByTestId('service-detail-page')).toBeVisible();
	});

	test('listing uses reading-ink metrics, no station numbers, and clean closing-band divider', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await openThemed(page, LISTING);
		await expect(page.getByTestId('station-strip')).not.toContainText(/\d/);
		const value = page.locator('[data-testid="service-metric"] .metric-value').first();
		expect(await css(value, 'color')).toBe(await css(page.locator('main h1'), 'color'));
		expect(await css(page.locator('[data-testid="service-metric"] .metric-label').first(), 'text-transform')).toBe('none');

		await expect(page.locator('main [data-slot="page-section"]')).toHaveCount(2);
		await expect(page.locator('main [data-slot="page-section-boundary"]')).toHaveCount(1);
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

	test('under reduced motion listing drawings stand still', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await openThemed(page, LISTING);
		const icons = page.locator('[data-testid="service-svg-panel"] [data-slot="svg-icon"]');
		expect(await icons.count()).toBeGreaterThan(0);
		for (const icon of await icons.all()) await expect(icon).toHaveAttribute('data-still', '');
	});
});

test('station deep link, reload and history', async ({ page }) => {
	const expectStation = async (id: string) => {
		const card = page.locator(`#service-${id}`);
		let previousTop = Number.NaN;
		let stableSamples = 0;
		await expect
			.poll(
				async () => {
					const { top, margin } = await card.evaluate((element) => ({
						top: element.getBoundingClientRect().top,
						margin: parseFloat(getComputedStyle(element).scrollMarginTop) || 0,
					}));
					stableSamples =
						Math.abs(top - margin) < 2 && Math.abs(top - previousTop) < 0.1
							? stableSamples + 1
							: 0;
					previousTop = top;
					return stableSamples;
				},
				{ intervals: [100], timeout: 10_000 },
			)
			.toBeGreaterThanOrEqual(3);
		await expect(page.getByTestId(`station-tab-${id}`)).toHaveAttribute('aria-current', 'true');
		expect(new URL(page.url()).searchParams.get('station')).toBe(id);
		expect(new URL(page.url()).searchParams.get('source')).toBe('deep-link');
	};

	await page.goto('/services?station=data-pipeline&source=deep-link');
	for (const reload of [false, true]) {
		if (reload) await page.reload();
		await expectStation('data-pipeline');
	}
	const ids = await page
		.locator('[data-testid^="station-tab-"]')
		.evaluateAll((tabs) =>
			tabs.map((tab) => tab.getAttribute('data-testid')!.slice('station-tab-'.length)),
		);
	const other = ids[(ids.indexOf('data-pipeline') + 1) % ids.length]!;
	expect(other).not.toBe('data-pipeline');
	await page.getByTestId(`station-tab-${other}`).press('Enter');
	await expectStation(other);
	await page.goto('/about');
	await page.goBack();
	await expectStation(other);
	await page.goForward();
	await expect(page).toHaveURL(/\/about$/);
	await page.goBack();
	await expectStation(other);
	await page.getByTestId('station-tab-data-pipeline').press('Enter');
	await expectStation('data-pipeline');
});
