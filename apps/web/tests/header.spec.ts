import { headerLanguageLink, pillControls } from './_support/header-controls';
import { blockExternalRequests } from './_support/helpers';
import { siteLabels } from '../src/lib/content/site-labels';
import { LANGUAGE_NAMES, resolveLabels } from '../src/lib/utils/locale';
import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from '@yesid/config/playwright';

import { menuItems } from '../src/lib/content/nav';
import type { Locale } from '../src/lib/types';
import { DEFAULT_LOCALE, resolveLocale } from '../src/lib/utils/locale';
import { AVAILABLE_LOCALES as PUBLISHED_LOCALES } from '../src/lib/utils/locale';

const CLIENT_LOGIN_URL = 'https://login.yesid.dev';
const headerWords = (locale: Locale) => resolveLabels(siteLabels.navChrome.shared, locale);

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const localized = (href: string, locale: Locale) =>
	locale === DEFAULT_LOCALE ? href : `/${locale}${href === '/' ? '' : href}`;
const start = (locale: Locale) => localized(menuItems[0]!.href, locale);
const next = (locale: Locale) =>
	PUBLISHED_LOCALES[(PUBLISHED_LOCALES.indexOf(locale) + 1) % PUBLISHED_LOCALES.length]!;
const samePath = (href: string) => (url: URL) => url.pathname === new URL(href, url).pathname;
const toggle = (page: Page, locale: Locale) =>
	page.getByRole('button', {
		name: new RegExp(
			`^(${literal(headerWords(locale).openMenuAria)}|${literal(headerWords(locale).closeMenuAria)})$`,
		),
	});
const menu = (page: Page, locale: Locale) =>
	page.getByRole('navigation', { name: headerWords(locale).menuOverlayAria });

// Wait for hydration before opening the menu so clicks never hit the pre-hydration popover fallback.
async function openMenu(page: Page, locale: Locale) {
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
	await expect(async () => {
		if (!(await menu(page, locale).isVisible())) await toggle(page, locale).click();
		await expect(menu(page, locale)).toBeVisible({ timeout: 1000 });
	}).toPass();
	return menu(page, locale);
}

async function assertSymmetricNavbarPipes(page: Page) {
	const splits = await page.getByTestId('nav-pill').evaluate(pill => {
		const renderedChildren = (parent: Element): Element[] =>
			[...parent.children].flatMap((child) => {
				const style = getComputedStyle(child);
				if (style.display === 'none' || style.visibility === 'hidden') return [];
				// A display: contents wrapper has no box. Its children participate in the pill's layout.
				if (style.display === 'contents') return renderedChildren(child);
				return child.getClientRects().length ? [child] : [];
			});
		const inkRect = (node: Element) => {
			const icon = node.querySelector('svg, .menu-toggle-top');
			if (icon && icon.getBoundingClientRect().width > 0) return icon.getBoundingClientRect();
			return node.getBoundingClientRect();
		};
		return [...pill.querySelectorAll('span[aria-hidden="true"]')].flatMap((element) => {
			const box = element.getBoundingClientRect();
			if (!element.getClientRects().length || getComputedStyle(element).visibility === 'hidden' ||
				box.width <= 0 || box.width > 2 || box.height <= 8) return [];

			let parent = element.parentElement!;
			while (parent !== pill && getComputedStyle(parent).display === 'contents') {
				parent = parent.parentElement!;
			}
			const items = renderedChildren(parent);
			const index = items.indexOf(element);
			const before = items[index - 1] ? inkRect(items[index - 1]!) : undefined;
			const after = index < 0 || !items[index + 1] ? undefined : inkRect(items[index + 1]!);
			return [{
				left: before ? box.left - before.right : null,
				right: after ? after.left - box.right : null,
			}];
		});
	});
	const width = page.viewportSize()!.width;
	if (width >= 768) expect(splits.length).toBeGreaterThan(0);
	for (const split of splits) {
		expect(split.left).not.toBeNull();
		expect(split.right).not.toBeNull();
		if (width >= 768) {
			expect(Math.abs(split.left! - split.right!), 'each navbar pipe has symmetric optical space').toBeLessThanOrEqual(2);
		} else {
			// Below 768px, 44px touch targets keep a 14px internal icon inset while split space compacts to 10px.
			expect(split.left!, 'phone navbar pipe clears the leading element').toBeGreaterThanOrEqual(0);
			expect(split.right!, 'phone navbar pipe clears the trailing icon').toBeGreaterThanOrEqual(0);
		}
	}
}

for (const locale of PUBLISHED_LOCALES) {
	test(`${locale}: the menu lists every destination, holds focus and gives it back on Escape`, async ({ page }) => {
		await page.goto(start(locale));
		const list = await openMenu(page, locale);

		// Open any collapsed mobile category toggles before checking every destination link is visible.
		const collapsed = list.locator('button[aria-expanded="false"]');
		while ((await collapsed.count()) > 0) {
			await collapsed.first().click();
		}
		for (const item of menuItems) {
			const expectedHref = item.href === CLIENT_LOGIN_URL
				? `${CLIENT_LOGIN_URL}/?lang=${locale}`
				: localized(item.href, locale);
			await expect(list.locator(`a[href="${expectedHref}"]`)).toBeVisible();
		}
		// The open menu holds destinations only; both controls stay in the pill, once each.
		const { theme, language } = pillControls(page);
		await expect(theme).toBeVisible();
		await expect(language).toBeVisible();
		await expect(page.getByTestId('theme-toggle')).toHaveCount(1);
		await expect(page.getByTestId('language-toggle')).toHaveCount(1);
		if (page.viewportSize()!.width >= 768) {
			await expect(toggle(page, locale)).toBeFocused();
		}
		await page.keyboard.press('Tab');
		await expect(page.getByRole('dialog').locator(':focus')).toHaveCount(1);

		await page.keyboard.press('Escape');
		await expect(list).toBeHidden();
		await expect(toggle(page, locale)).toBeFocused();
	});

	test(`${locale}: a menu destination navigates and closes the menu`, async ({ page }) => {
		const target = menuItems.at(-1)!;
		await page.goto(start(locale));
		const list = await openMenu(page, locale);
		await list.getByRole('link').getByText(resolveLocale(target.label, locale), { exact: true }).click();

		await expect(page).toHaveURL(samePath(localized(target.href, locale)));
		await expect(list).toBeHidden();
	});

	test(`${locale}: the language switch goes to the next locale`, async ({ page }) => {
		await page.goto(start(locale));
		await headerLanguageLink(page);
		await page
			.getByRole('link', { name: new RegExp(`^${literal(headerWords(locale).localeSwitcherAria)}\\s?:`) })
			.click();

		await expect(page).toHaveURL(samePath(start(next(locale))));
		await expect(page.locator('html')).toHaveAttribute('lang', next(locale));
	});

	// Links that don't fit move to the menu once the app script measures them, so poll the settled pill.
	test(`${locale}: the header stays inside the viewport`, async ({ page }) => {
		await page.goto(start(locale));
		if (page.viewportSize()!.width < 500) {
			await expect(page.getByTestId('nav-pill').getByRole('link', { name: resolveLocale(menuItems.find(item => item.href === '/contact')!.label, locale), exact: true })).toBeVisible();
		}
		await expect.poll(async () => {
			const pill = (await page.getByTestId('nav-pill').boundingBox())!;
			return pill.x >= 0 && pill.x + pill.width <= page.viewportSize()!.width;
		}).toBe(true);
	});
}

// The theme switch and language signpost stay in the navbar pill at every width.
// SiteHeader 0.42 shows priority 2 links from a 500px header until links-fit measures them; with both controls
// in the pill that first row is wider than headers of about 500 to 555px, so that band is left to yesid.design.
const CONTROL_WIDTHS = [320, 360, 375, 390, 414, 480, 600, 768, 1024, 1280, 1440, 1920];
const contactLabel = (locale: Locale) => resolveLocale(menuItems.find((item) => item.href === '/contact')!.label, locale);

async function expectControlsInPill(page: Page, locale: Locale) {
	const shared = headerWords(locale);
	const { theme, language } = pillControls(page);
	await expect(theme).toBeVisible();
	await expect(language).toBeVisible();
	await expect(theme).toHaveAccessibleName(shared.themeToggleAria);
	// Named by the language it leads to; French puts a no-break space before the colon (yesid.design 0.59).
	await expect(language).toHaveAccessibleName(
		new RegExp(`^${literal(shared.localeSwitcherAria)}\\s?: ${literal(LANGUAGE_NAMES[next(locale)])} [(]`),
	);
	for (const control of [theme, language]) {
		const box = (await control.boundingBox())!;
		expect(box.width).toBeGreaterThanOrEqual(44);
		expect(box.height).toBeGreaterThanOrEqual(44);
	}
	const width = page.viewportSize()!.width;
	const pill = (await page.getByTestId('nav-pill').boundingBox())!;
	expect(pill.x).toBeGreaterThanOrEqual(0);
	expect(pill.x + pill.width).toBeLessThanOrEqual(width);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
	if (width >= 375 && width < 500) {
		await expect(page.getByTestId('nav-pill').getByRole('link', { name: contactLabel(locale), exact: true })).toBeVisible();
	}
}

const controlBoxes = (page: Page) => page.evaluate(() =>
	['theme-toggle', 'language-toggle'].map((id) => {
		const box = document.querySelector(`[data-testid="nav-pill"] [data-testid="${id}"]`)!.getBoundingClientRect();
		return { x: box.x, y: box.y, width: box.width, height: box.height };
	}));

for (const locale of PUBLISHED_LOCALES) {
	test.describe(`${locale}: pill controls`, () => {
		test.beforeEach(({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit width resize sweep runs once on desktop.');
	});

		test('stay in the pill at every width after hydration', async ({ page }) => {
			for (const width of CONTROL_WIDTHS) {
				await page.setViewportSize({ width, height: 900 });
				await page.goto(start(locale));
				await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
				await page.evaluate(() => document.fonts.ready);
				await expectControlsInPill(page, locale);
			}
		});

		test('keep their place through hydration', async ({ page }) => {
			// Hold the app bundles so the server-rendered header can be measured before hydration.
			let release = () => {};
			let bundles = Promise.resolve();
			await page.route('**/_app/immutable/**/*.js', async (route) => {
				await bundles;
				await route.continue();
			});
			try {
				for (const width of CONTROL_WIDTHS) {
					bundles = new Promise<void>((resolve) => { release = resolve; });
					await page.setViewportSize({ width, height: 900 });
					await page.goto(start(locale), { waitUntil: 'commit' });
					await expect(pillControls(page).language).toBeVisible();
					await page.evaluate(() => document.fonts.ready);
					await expect(page.locator('html')).not.toHaveAttribute('data-hydrated');
					const before = await controlBoxes(page);
					release();
					await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
					await page.evaluate(() => document.fonts.ready);
					await expect.poll(async () => {
						const after = await controlBoxes(page);
						return Math.max(...after.flatMap((box, i) => [
							Math.abs(box.x - before[i]!.x), Math.abs(box.y - before[i]!.y),
							Math.abs(box.width - before[i]!.width), Math.abs(box.height - before[i]!.height),
						]));
					}).toBeLessThanOrEqual(1.5);
				}
			} finally {
				release();
				await page.unrouteAll({ behavior: 'wait' });
			}
		});

		test('are reached by keyboard in pill order', async ({ page }) => {
			for (const width of [320, 390, 768, 1440]) {
				await page.setViewportSize({ width, height: 900 });
				await page.goto(start(locale));
				await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
				const { theme, language } = pillControls(page);
				const focused = () => page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
				for (let step = 0; step < 20 && (await focused()) !== 'theme-toggle'; step++) await page.keyboard.press('Tab');
				await expect(theme).toBeFocused();
				await page.keyboard.press('Tab');
				await expect(language).toBeFocused();
				await page.keyboard.press('Tab');
				await expect(toggle(page, locale)).toBeFocused();
			}
		});
	});

	test.describe(`${locale}: pill controls without JavaScript`, () => {
		test.use({ javaScriptEnabled: false });
		test.beforeEach(({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit width resize sweep runs once on desktop.');
	});

		test('stay in the pill at every width', async ({ page }) => {
			for (const width of CONTROL_WIDTHS) {
				await page.setViewportSize({ width, height: 900 });
				await page.goto(start(locale));
				await page.evaluate(() => document.fonts.ready);
				await expectControlsInPill(page, locale);
			}
		});
	});
}

// Five-column mega-menu (Services · Client projects · My projects · Explore · Connect) with
// collapsible catalog categories on mobile and exact current-route highlighting.
const menuHeadings: Record<Locale, { services: string; clientProjects: string; myProjects: string; explore: string; connect: string }> = {
	en: { services: 'SERVICES', clientProjects: 'CLIENT PROJECTS', myProjects: 'MY PROJECTS', explore: 'EXPLORE', connect: 'CONTACT' },
	fr: { services: 'SERVICES', clientProjects: 'PROJETS CLIENTS', myProjects: 'MES PROJETS', explore: 'EXPLORER', connect: 'CONTACT' },
	es: { services: 'SERVICIOS', clientProjects: 'PROYECTOS DE CLIENTES', myProjects: 'MIS PROYECTOS', explore: 'EXPLORA', connect: 'CONTACTO' },
};

for (const locale of PUBLISHED_LOCALES) {
	test(`${locale}: the menu groups every destination once, keeps the current state and its locale href`, async ({ page }) => {
		const labels = menuHeadings[locale];
		await page.goto(localized('/projects', locale));
		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		await assertSymmetricNavbarPipes(page);
		const list = await openMenu(page, locale);

		const isMobile = page.viewportSize()!.width < 768;
		const headings = list.getByRole('heading', { level: 3 });
		const expectedHeadings = [
			labels.services,
			labels.clientProjects,
			labels.myProjects,
			labels.explore,
			labels.connect,
		];
		if (isMobile) {
			// Collapsible catalog groups include an item count inside the heading button; match labels.
			const headingTexts = await headings.allTextContents();
			expect(headingTexts).toHaveLength(expectedHeadings.length);
			for (const [index, expectedLabel] of expectedHeadings.entries()) {
				expect(headingTexts[index]).toContain(expectedLabel);
			}
			// Catalog categories start collapsed on mobile unless one holds the active route (/projects is in My projects).
			for (const label of [labels.services, labels.clientProjects]) {
				await expect(list.getByRole('button', { name: new RegExp(label, 'i') })).toHaveAttribute('aria-expanded', 'false');
			}
			await expect(list.getByRole('button', { name: new RegExp(labels.myProjects, 'i') })).toHaveAttribute('aria-expanded', 'true');
		} else {
			expect(await headings.allTextContents()).toEqual(expectedHeadings);
		}
		const columns = await list.locator('[data-slot="menu-group"]').evaluateAll(groups =>
			new Set(groups.map(group => Math.round(group.getBoundingClientRect().left))).size);
		if (isMobile) expect(columns).toBe(1);
		else if (page.viewportSize()!.width >= 1280) expect(columns).toBe(5);
		else expect(columns, 'tablet menu uses organized columns').toBeGreaterThan(1);

		const links = await list.locator('a[href]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
		const expectedCore = menuItems.map((item) =>
			item.href === CLIENT_LOGIN_URL
				? `${CLIENT_LOGIN_URL}/?lang=${locale}`
				: localized(item.href, locale),
		);
		for (const href of expectedCore) expect(links).toContain(href);
		expect(new Set(links).size).toBe(links.length);

		const projects = list.locator(`a[href="${localized('/projects', locale)}"]`);
		await expect(projects).toHaveCount(1);
		await expect(projects).toHaveAttribute('aria-current', 'page');
		// Every other destination is not marked current.
		await expect(list.locator('a[aria-current="page"]')).toHaveCount(1);

		// The grouped menu keeps the dialog contract: Escape closes it and restores the trigger.
		await page.keyboard.press('Escape');
		await expect(list).toBeHidden();
		await expect(toggle(page, locale)).toBeFocused();
	});
}

// Kit 3 forwards native events for direct links, but has no accepted-start subscription.
test('an open menu survives direct language links and Escape restores the trigger', async ({ page }) => {
	await page.goto('/services');
	await openMenu(page, 'en');
	await page.getByTestId('language-toggle').click();
	await expect(page).toHaveURL(samePath('/fr/services'));
	await expect(menu(page, 'fr')).toBeVisible();
	await expect(page.getByTestId('language-toggle')).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(menu(page, 'fr')).toBeHidden();
	await expect(toggle(page, 'fr')).toBeFocused();
});

test('a language link landing on a router redirect closes the menu with the Kit 3 fallback', async ({ page }) => {
	// Emulate an editorial redirect in Kit's data response, preserving a real native click and router hooks.
	await page.route('**/fr/services/__data.json*', route => route.fulfill({
		contentType: 'application/json',
		body: JSON.stringify({ type: 'redirect', location: '/fr/projects' }),
	}));
	await page.goto('/services');
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
	await openMenu(page, 'en');
	await page.getByTestId('language-toggle').click();
	await expect(page).toHaveURL(samePath('/fr/projects'));
	await expect(menu(page, 'fr')).toBeHidden();
	await expect(page.locator('[data-testid="language-toggle"]:focus')).toHaveCount(0);
});

test('CMS client login link and social footer wording stay accessible and distinct across locales', async ({ page }, testInfo) => {
	test.skip(testInfo.project.name !== 'desktop', 'Explicit locale/width/theme nav wording and login check runs once on desktop.');
	await blockExternalRequests(page);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.route('https://login.yesid.dev/**', (route) =>
		route.fulfill({ body: '<title>Login destination</title>', contentType: 'text/html' }),
	);
	const copy = {
		en: { path: '/', social: 'Elsewhere', contact: 'CONTACT', stamp: 'NAVIGATION · ALL ROUTES' },
		fr: { path: '/fr', social: 'Ailleurs', contact: 'CONTACT', stamp: 'NAVIGATION · TOUTES LES ROUTES' },
		es: { path: '/es', social: 'En otros lugares', contact: 'CONTACTO', stamp: 'NAVEGACIÓN · TODAS LAS RUTAS' },
	} as const;
	const entry = menuItems.find((item) => item.href === CLIENT_LOGIN_URL)!;

	for (const locale of PUBLISHED_LOCALES) {
		const words = copy[locale];
		for (const width of [390, 1440]) {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(words.path);
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');

			// Footer social nav stays separate from menu groups.
			const social = page.getByRole('contentinfo').getByRole('navigation', { name: words.social, exact: true });
			await expect(social).toBeVisible();
			for (const name of ['GitHub', 'LinkedIn', 'Upwork']) {
				await expect(social.getByRole('link', { name, exact: true })).toBeVisible();
			}

			// CMS login link stays out of the top pill and inside the menu with locale query param.
			await expect(page.getByTestId('nav-pill').getByRole('link', { name: /login|client|clientes/i })).toHaveCount(0);
			const list = await openMenu(page, locale);
			const dialog = page.getByRole('dialog');
			await expect(dialog.getByText(words.stamp, { exact: true })).toHaveCount(0);
			const groups = dialog.locator('[data-slot="menu-group"]');
			await expect(groups).toHaveCount(5);
			await expect(groups.getByRole('heading', { name: words.social, exact: true })).toHaveCount(0);
			await expect(groups.getByRole('heading', { name: words.contact, exact: true })).toBeVisible();

			const loginLink = list.getByRole('link', {
				name: `${resolveLocale(entry.label, locale)} ${resolveLocale(entry.subtitle!, locale)}`,
				exact: true,
			});
			await expect(loginLink).toBeVisible();
			await expect(loginLink).toHaveAttribute('href', `${CLIENT_LOGIN_URL}/?lang=${locale}`);
			await expect(loginLink).not.toHaveAttribute('target', '_blank');
			const box = (await loginLink.boundingBox())!;
			expect(box.width).toBeGreaterThanOrEqual(44);
			expect(box.height).toBeGreaterThanOrEqual(44);
			if (width === 1440) {
				await expectAccessible(page, { include: '[role="dialog"]' });
				await loginLink.focus();
				await page.keyboard.press('Enter');
				await expect(page).toHaveURL(`${CLIENT_LOGIN_URL}/?lang=${locale}`);
			} else {
				await page.keyboard.press('Escape');
				await expect(dialog).toBeHidden();
			}
		}
	}
});
