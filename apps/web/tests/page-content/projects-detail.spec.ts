import { siteLabels } from '../../src/lib/content/site-labels';
import { projects } from '../../src/lib/content/projects';
import { AVAILABLE_LOCALES as PUBLISHED_LOCALES } from '../../src/lib/utils/locale';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { gotoFirstDetail, nextFrames, projectDetailLinks } from '../_support/helpers';
import { tokenColor } from '../_support/token-color';

test.skip(({ viewport }) => viewport!.width < 1024, 'Desktop composition or viewport-independent.');

const transit = '/projects/transit-data-pipeline';
const cafe = '/projects/cafe-arona';

const developerSummaries = {
	en: 'The tools behind each part of Transit, then the tests and the size of the code, dated.',
	fr: 'Les outils derrière chaque partie de Transit, puis les tests et la taille du code, datés.',
	es: 'Las herramientas detrás de cada parte de Transit, y luego las pruebas y el tamaño del código, con fecha.',
} as const;
const developersTitle = { en: 'For developers', fr: 'Pour les développeurs', es: 'Para desarrolladores' } as const;

const gotoFirstProject = (page: Page): Promise<string> =>
	gotoFirstDetail(page, '/projects', projectDetailLinks, 'project-detail-page');

async function openAt(page: Page, path: string, width: number, height = 900) {
	await page.setViewportSize({ width, height });
	await page.goto(path);
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
	await page.evaluate(() => document.fonts.ready);
}

const box = (locator: Locator) => locator.evaluate(el => {
	const r = el.getBoundingClientRect();
	return { left: r.left, right: r.right, width: r.width, top: r.top, bottom: r.bottom };
});

/** Visible tape or ruler backgrounds inside main; drawn pen strokes are allowed. */
const visibleHazards = (page: Page) => page.locator('main').evaluate(main =>
	[...main.querySelectorAll<HTMLElement>('[data-slot="separator"]:not(.hand-drawn-line)')].filter(el => {
		const style = getComputedStyle(el);
		return el.getClientRects().length > 0 && style.display !== 'none' && style.backgroundImage.includes('repeating-linear-gradient');
	}).length);

test('a generated private project keeps its repository non-clickable on the page', async ({ page }) => {
	const project = projects.find(item => item.repoPrivate && item.liveUrl?.trim());
	if (!project) throw new Error('Fixture requires a private project with a live link');
	for (const locale of PUBLISHED_LOCALES) {
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const response = await page.goto(`${prefix}/projects/${project.slug}`);
		expect(response?.status()).toBe(200);
		await expect(page.getByTestId('project-detail-page')).toBeVisible();
		const cards = page.getByTestId('project-links-card');
		const privateState = cards.getByTestId('project-repo-private');
		await expect(privateState.filter({ visible: true })).toBeVisible();
		expect(await privateState.evaluateAll(nodes => nodes.some(node => node.closest('a')))).toBe(false);
		const hrefs = await cards.locator('a').evaluateAll(links => links.map(link => link.getAttribute('href')));
		expect(hrefs.every(href => href !== null && [project.liveUrl, project.docsUrl].includes(href))).toBe(true);
		await expect(cards.filter({ visible: true }).getByRole('link', {
			name: siteLabels.projectsChrome.detail.glance.liveSiteLabel[locale]!, exact: true,
		})).toHaveAttribute('href', project.liveUrl!);
	}
});

test.describe('/projects/[slug] detail page content', () => {
	test('project detail page renders with header + sections', async ({ page }) => {
		await gotoFirstProject(page);

		await expect(page.locator('[data-testid="project-detail-page"]')).toBeVisible();
		const header = page.locator('[data-testid="project-detail-header"]');
		await expect(header).toBeVisible();
		await expect(header.getByRole('heading', { level: 1 })).toHaveText(/.+/);
	});

	test('project sections render as h2 headings with data-section-index', async ({ page }) => {
		await gotoFirstProject(page);

		const sectionBlocks = page.locator('[data-section-index]');
		const count = await sectionBlocks.count();
		expect(count).toBeGreaterThan(0);

		for (let i = 0; i < count; i++) {
			const heading = sectionBlocks.nth(i).locator('h2.section-title');
			await expect(heading).toBeVisible();
			const text = await heading.textContent();
			expect(text?.trim().length).toBeGreaterThan(0);
		}
	});

	test('project detail renders TOC (table of contents) on desktop', async ({ page }) => {
		await gotoFirstProject(page);

		const tocColumn = page.locator('.toc-column');
		await expect(tocColumn).toBeVisible();

		const tocItems = tocColumn.locator('nav.toc-nav button.toc-item');
		expect(await tocItems.count()).toBeGreaterThan(0);
		await expect(tocItems.first()).toBeVisible();
		await expect(tocItems.first()).toHaveText(/.+/);
	});

	test('project detail renders TOC pill on mobile', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport matrix runs once on desktop.');
		await page.setViewportSize({ width: 390, height: 844 });

		await gotoFirstProject(page);

		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		await page.locator('.sections-column [data-section-index]').nth(2).scrollIntoViewIfNeeded();

		const tocPill = page.getByTestId('toc-pill');
		await expect(tocPill).toBeVisible();
		const pillButton = tocPill.getByRole('button').first();
		await pillButton.click();
		const picked = tocPill.getByRole('navigation').getByRole('button').nth(3);
		await picked.click();
		await expect(pillButton).toHaveAttribute('aria-expanded', 'false');
		await pillButton.click();
		await expect(picked).toHaveAttribute('aria-current', 'location');
	});

	test('project glance panel renders on desktop', async ({ page }) => {
		await gotoFirstProject(page);

		const glancePanel = page.locator('[data-testid="project-glance-panel"]');
		await expect(glancePanel).toBeVisible();

		const boxRect = await glancePanel.boundingBox();
		expect(boxRect).not.toBeNull();
		expect(boxRect!.width).toBeGreaterThan(0);
		expect(boxRect!.height).toBeGreaterThan(0);
	});

	test('project detail renders README section when present', async ({ page }) => {
		await gotoFirstProject(page);

		const centerHeadings = page.locator('.sections-column h2.section-title');
		expect(await centerHeadings.count()).toBeGreaterThan(0);

		const readmeHeading = page
			.locator('.sections-column h2.section-title')
			.filter({ hasText: siteLabels.projectsChrome.detail.readmeSectionTitle.en });
		if (await readmeHeading.count() > 0) {
			await expect(readmeHeading.first()).toBeVisible();
		}
	});

	test('project detail glance panel shows non-empty metadata', async ({ page }) => {
		await gotoFirstProject(page);

		const glancePanel = page.locator('[data-testid="project-glance-panel"]');
		await expect(glancePanel).toBeVisible();

		const overviewTitle = glancePanel.locator('h2.section-title').filter({ hasText: siteLabels.projectsChrome.detail.glance.overview.en });
		await expect(overviewTitle).toBeVisible();
		const overview = glancePanel.locator('.glance-overview');
		await expect(overview).toBeVisible();
		expect((await overview.innerText()).trim().length).toBeGreaterThan(0);

		const stackTitle = glancePanel.locator('h2.section-title').filter({ hasText: siteLabels.projectsChrome.detail.glance.stack.en });
		await expect(stackTitle).toBeVisible();
	});
});

test.describe('case-study editorial frame, dividers, hover, and phone pill', () => {
	test.beforeEach(({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport/theme matrix runs once on desktop.');
	});

	test('case study keeps 1:2:1 at 1440 and caps the story at 48rem at 1920', async ({ page }) => {
		await openAt(page, transit, 1440);
		const [left, center, right] = await Promise.all([
			box(page.locator('[data-slot="detail-shell-left"]')),
			box(page.locator('[data-slot="detail-shell-center"]')),
			box(page.locator('[data-slot="detail-shell-right"]')),
		]);
		expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(1);
		expect(Math.abs(center.width - 2 * left.width)).toBeLessThanOrEqual(2);

		await openAt(page, transit, 1920);
		const viewport = await page.evaluate(() => document.documentElement.clientWidth);
		const wide = {
			left: await box(page.locator('[data-slot="detail-shell-left"]')),
			center: await box(page.locator('[data-slot="detail-shell-center"]')),
			right: await box(page.locator('[data-slot="detail-shell-right"]')),
			contents: await box(page.locator('.toc-column')),
			facts: await box(page.locator('.glance-column')),
		};
		expect(Math.abs(wide.center.width - 768)).toBeLessThanOrEqual(1);
		expect(Math.abs((wide.center.left + wide.center.right) / 2 - viewport / 2)).toBeLessThanOrEqual(1);
		expect(wide.contents.width).toBeGreaterThan(left.width);
		expect(wide.facts.width).toBeGreaterThan(right.width);
		expect(Math.abs(wide.contents.left - wide.left.left)).toBeLessThanOrEqual(1);
		expect(Math.abs(wide.facts.right - wide.right.right)).toBeLessThanOrEqual(1);
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	});

	test('case-study header keeps crosshair, chevrons, links, and drops edge readouts', async ({ page }) => {
		await openAt(page, transit, 1440);
		const header = page.getByTestId('project-detail-header');
		await expect(header.locator('.header__edge')).toHaveCount(0);
		await expect(header.getByTestId('project-header-crosshair')).toBeVisible();
		await expect(header.locator('.header__chevron')).toHaveCount(3);
		await expect(header.getByRole('link', { name: '← All projects' })).toBeVisible();
		await expect(header.getByRole('link', { name: /Live site/ })).toBeVisible();
	});

	test('contents keep section numbers and phone pill omits n/total counters', async ({ page }) => {
		await openAt(page, transit, 1440);
		const contents = page.locator('.toc-column nav');
		await expect(contents).toContainText('01');
		expect(await contents.innerText()).not.toMatch(/\d+\s*\/\s*\d+/);

		await openAt(page, transit, 390, 844);
		const pill = page.getByTestId('toc-pill').getByRole('button').first();
		await expect(pill).toBeVisible();
		expect(await pill.innerText()).not.toMatch(/\d+\s*\/\s*\d+/);
		expect(await pill.getAttribute('aria-label')).not.toMatch(/\d+\s*\/\s*\d+/);
	});

	test('case study uses drawn lines above body and closing band, and none before footer', async ({ page }) => {
		await openAt(page, transit, 1440);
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
		expect(await visibleHazards(page)).toBe(0);

		const boundary = page.locator('[data-slot="page-section-boundary"]');
		await expect(boundary).toHaveCount(1);
		await expect(boundary).toHaveAttribute('data-stroke-segments', '5');
		const line = await box(boundary);
		const band = await box(page.getByTestId('project-cta'));
		expect(line.bottom).toBeLessThanOrEqual(band.top + 1);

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

	test('Café Arona code panel uses a solid yellow title rule without tape or ticks', async ({ page }) => {
		await page.addInitScript(() => localStorage.setItem('sections-choice', 'expanded'));
		await openAt(page, cafe, 1440);
		const terminal = page.locator('[data-slot="terminal-panel"]').first();
		await terminal.scrollIntoViewIfNeeded();
		await expect(terminal).toHaveClass(/terminal-rule-line/);
		await expect(terminal.locator(':scope > .terminal-rule')).toHaveCount(0);
		await expect(terminal.locator(':scope > .terminal-titlebar')).toHaveCSS('border-bottom-color', await tokenColor(page, 'var(--accent)'));
		expect(await visibleHazards(page)).toBe(0);
	});

	test('impact figures read in reading ink with sentence-case labels', async ({ page }) => {
		await openAt(page, transit, 1440);
		const card = page.getByTestId('project-impact-card');
		const value = card.locator('.metric-value').first();
		const label = card.locator('.label-reading').first();
		expect(await value.evaluate(el => getComputedStyle(el).color)).toBe(await tokenColor(page, 'var(--foreground)'));
		await expect(label).toHaveCSS('text-transform', 'none');
		expect(await label.evaluate(el => getComputedStyle(el).fontFamily)).not.toMatch(/mono/i);
	});

	for (const theme of ['dark', 'light'] as const) {
		test(`hover lights edges without a halo in ${theme}`, async ({ page }) => {
			await page.addInitScript(t => localStorage.setItem('theme', t), theme);
			await openAt(page, transit, 1440);
			const heading = page.locator('.sections-column [data-section-index="1"] .section-header');
			const card = page.locator('.sections-column [data-section-index="1"] [data-slot="card"]').first();
			await heading.scrollIntoViewIfNeeded();
			await page.mouse.move(0, 0);
			const restingShadow = await card.evaluate(el => getComputedStyle(el).boxShadow);
			await heading.hover();
			const title = heading.locator('.section-title');
			await expect.poll(() => title.evaluate(el => getComputedStyle(el).color)).toBe(await tokenColor(page, 'var(--primary)'));
			const hoverShadow = await card.evaluate(el => getComputedStyle(el).boxShadow);
			expect(hoverShadow).toBe(restingShadow);
			expect(hoverShadow === 'none' || hoverShadow.includes('inset')).toBe(true);

			const tile = page.getByTestId('project-image-gallery-trigger').filter({ visible: true }).first();
			await tile.scrollIntoViewIfNeeded();
			await page.mouse.move(0, 0);
			const before = await tile.evaluate(el => getComputedStyle(el).borderColor);
			await tile.hover();
			await expect.poll(() => tile.evaluate(el => getComputedStyle(el).transform)).toBe('matrix(1, 0, 0, 1, 0, -1)');
			expect(await tile.evaluate(el => getComputedStyle(el).borderColor)).not.toBe(before);
			expect(await tile.evaluate(el => getComputedStyle(el).boxShadow)).toBe('none');

			const badge = page.getByTestId('work-service-badge').first();
			await badge.scrollIntoViewIfNeeded();
			await badge.hover();
			await expect.poll(() => badge.evaluate(el => getComputedStyle(el).transform)).toBe('matrix(1, 0, 0, 1, 0, -1)');
			expect(await badge.evaluate(el => getComputedStyle(el).boxShadow)).toBe('none');
		});
	}

	test('phone contents pill steps aside at the closing band and returns on scroll back', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await openAt(page, transit, 390, 844);
		const pill = page.getByTestId('toc-pill');
		await page.locator('.sections-column [data-section-index="2"]').scrollIntoViewIfNeeded();
		await expect(pill).toBeVisible();

		const contact = page.getByTestId('project-cta-band-contact');
		await contact.focus();
		await expect(contact).toBeFocused();
		await expect(pill).toHaveCount(0);
		const covered = await contact.evaluate(el => {
			const r = el.getBoundingClientRect();
			const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
			return !(hit && (hit === el || el.contains(hit)));
		});
		expect(covered).toBe(false);

		await page.locator('.sections-column [data-section-index="2"]').scrollIntoViewIfNeeded();
		await expect(pill).toBeVisible();
	});
});

test.describe('first-visit section state and CSP', () => {
	test.use({ storageState: { cookies: [], origins: [] } });

	test.beforeEach(({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport/locale matrix runs once on desktop.');
	});

	for (const locale of ['en', 'fr', 'es'] as const) {
		test(`"For developers" starts closed with its one-line summary (${locale})`, async ({ page }) => {
			const prefix = locale === 'en' ? '' : `/${locale}`;
			await openAt(page, `${prefix}${transit}`, 1440);
			const developers = page.locator('.sections-column .section-block').filter({
				has: page.locator('.section-title', { hasText: developersTitle[locale] }),
			});
			const trigger = developers.locator('[data-section-trigger]').first();
			await expect(trigger).toHaveAttribute('aria-expanded', 'false');
			await expect(developers.getByTestId('project-section-summary')).toHaveText(developerSummaries[locale]);
			await expect(page.locator('.sections-column [data-section-index="0"] [data-section-trigger]').first()).toHaveAttribute('aria-expanded', 'true');
			if (locale === 'en') {
				await page.locator('.toc-column nav').getByRole('button', { name: developersTitle.en }).click();
				await expect(trigger).toHaveAttribute('aria-expanded', 'true');
				await expect(developers.getByTestId('project-section-summary')).toBeVisible();
			}
		});
	}

	test('a saved Expand all still wins over the first-visit state', async ({ page }) => {
		await page.addInitScript(() => localStorage.setItem('sections-choice', 'expanded'));
		await openAt(page, transit, 1440);
		const developers = page.locator('.sections-column .section-block').filter({
			has: page.locator('.section-title', { hasText: developersTitle.en }),
		});
		await expect(developers.locator('[data-section-trigger]').first()).toHaveAttribute('aria-expanded', 'true');
	});

	for (const path of [transit, `/fr${cafe}`]) {
		test(`hydration on ${path} respects CSP`, async ({ page }) => {
			await page.addInitScript(() => {
				const violations: object[] = [];
				Object.assign(window, { cspViolations: violations });
				document.addEventListener('securitypolicyviolation', event => violations.push({
					blocked: event.blockedURI, directive: event.violatedDirective, source: event.sourceFile,
				}));
			});
			await openAt(page, path, 1440);
			expect(await page.locator('meta[http-equiv="content-security-policy"]').getAttribute('content')).not.toContain("'unsafe-eval'");
			await nextFrames(page, 2);
			expect(await page.evaluate(() => Reflect.get(window, 'cspViolations'))).toEqual([]);
		});
	}
});
