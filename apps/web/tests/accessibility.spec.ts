import { expectAccessible } from './_support/accessibility';
import { siteLabels } from '../src/lib/content/site-labels';
import { resolveLabels } from '../src/lib/utils/locale';
import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow, expectTapTargets } from '@yesid/config/playwright';

import { contactContent } from '../src/lib/content/contact-page';
import { menuItems } from '../src/lib/content/nav';
import type { Locale } from '../src/lib/types';
import { AVAILABLE_LOCALES as PUBLISHED_LOCALES, DEFAULT_LOCALE } from '../src/lib/utils/locale';
import { visibleContactTerminal } from './_support/helpers';
import { fixturePost, fixtureProject, fixtureService } from './_support/content-fixtures';

const headerWords = (locale: Locale) => resolveLabels(siteLabels.navChrome.shared, locale);

const localized = (path: string, locale: Locale) =>
	locale === DEFAULT_LOCALE ? path : `/${locale}${path === '/' ? '' : path}`;

type PageEntry = { locale: Locale; url: string; post: boolean; status: 200 | 404 };

// One page per template in the default locale plus one non-default locale spot check per template.
const templates: readonly { path: (locale: Locale) => string; post?: boolean; status: 200 | 404 }[] = [
	{ path: () => '/', status: 200 },
	{ path: () => '/about', status: 200 },
	{ path: () => '/contact', status: 200 },
	{ path: () => '/services', status: 200 },
	{ path: () => `/services/${fixtureService.id}`, status: 200 },
	{ path: () => '/projects', status: 200 },
	{ path: () => `/projects/${fixtureProject.slug}`, status: 200 },
	{ path: () => '/blog', status: 200 },
	{ path: () => '/blog/personal', status: 200 },
	{ path: (locale) => `/blog/${fixturePost(locale).slug}`, post: true, status: 200 },
	{ path: () => '/legal/privacy', status: 200 },
	{ path: () => '/no-such-responsive-axe-page', status: 404 },
];

const spotCheckLocales = PUBLISHED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);

const pages: PageEntry[] = templates.flatMap((template, index) => {
	const spotLocale = spotCheckLocales[index % spotCheckLocales.length];
	const locales: Locale[] = spotLocale ? [DEFAULT_LOCALE, spotLocale] : [DEFAULT_LOCALE];
	return locales.map((locale): PageEntry => ({
		locale,
		url: localized(template.path(locale), locale),
		post: Boolean(template.post),
		status: template.status,
	}));
});

async function open(page: Page, { url, post, status }: PageEntry) {
	const response = await page.goto(url);
	expect(response?.status(), url).toBe(status);
	if (post) await expect(page.getByTestId('blog-detail-page')).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	for (const diagram of await page.getByTestId('mermaid-diagram').all()) {
		await expect(diagram).toHaveAttribute('data-rendering', 'false');
	}
}

async function openMenu(page: Page, locale: Locale) {
	const menu = page.getByRole('navigation', { name: headerWords(locale).menuOverlayAria });
	await expect(async () => {
		if (!(await menu.isVisible()))
			await page.getByRole('button', { name: headerWords(locale).openMenuAria }).click();
		await expect(menu).toBeVisible({ timeout: 1000 });
	}).toPass();
}

test.describe('accessibility', { tag: '@theme' }, () => {
	for (const entry of pages) {
		test(`${entry.url} has no serious or critical axe violations`, async ({ page }) => {
			await open(page, entry);
			await expectAccessible(page);
		});
	}

	for (const locale of PUBLISHED_LOCALES) {
		test(`${locale}: the open menu has no serious or critical axe violations`, async ({ page }) => {
			await page.goto(localized(menuItems[0]!.href, locale));
			await openMenu(page, locale);
			await expectAccessible(page, { include: '[role="dialog"]' });
		});
	}

	test('the contact form stays accessible while it shows its errors', async ({ page }) => {
		await page.goto('/contact');
		const form = visibleContactTerminal(page);
		await form.getByTestId('contact-submit').click();
		await expect(form.getByTestId('contact-error-summary')).toBeVisible();
		await expect(
			form.getByText('✗ ' + contactContent.validation.required.en.replace('{field}', contactContent.formTerminal.fields.name.label.en)),
		).toBeVisible();
		for (const key of ['name', 'email', 'message']) {
			const field = form.getByRole('textbox').and(form.locator(`[name="${key}"]`));
			await expect(field).toHaveAttribute('aria-invalid', 'true');
		}
		await expectAccessible(page);
	});
});

// Links in CMS body copy are text links (WCAG 2.5.8 inline exception); its other controls are still measured.
const TAP_EXEMPT = ['[data-testid="blog-section-body"] a'];

for (const entry of pages.filter((item) => item.status === 200)) {
	test(`${entry.url} keeps the page skeleton, fits the viewport and sizes its targets`, async ({ page }, testInfo) => {
		test.skip(testInfo.project.name === 'reduced-motion', 'Desktop already verifies skeleton and tap targets.');
		await open(page, entry);
		await page.keyboard.press('Tab');
		await expect(page.locator(':focus')).toHaveAttribute('href', '#main');
		await expect(page.locator(':focus')).toHaveAccessibleName(headerWords(entry.locale).skipToContentLabel);
		await expect(page.getByRole('banner')).toHaveCount(1);
		await expect(page.getByRole('main')).toHaveAttribute('id', 'main');
		await expect(page.getByRole('contentinfo')).toHaveCount(1);
		await expectNoHorizontalOverflow(page);
		await expectTapTargets(page, { exclude: TAP_EXEMPT });
	});
}
