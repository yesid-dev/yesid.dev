import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { aboutPageContent } from '../src/lib/content/about-page';
import { contactLines, sentenceCase } from '../src/lib/components/about/about-copy';
import { siteLabels } from '../src/lib/content/site-labels';
import { resolveLocale } from '../src/lib/utils/locale';
import { blockExternalRequests, nextFrames } from './_support/helpers';
import { tokenColor } from './_support/token-color';

const LOCALES = ['en', 'fr', 'es'] as const;
type Locale = (typeof LOCALES)[number];
const aboutPath = (locale: Locale) => (locale === 'en' ? '/about' : `/${locale}/about`);
const QUOTE = {
	en: (i: number, n: number) => `Quote ${i} of ${n}`,
	fr: (i: number, n: number) => `Citation ${i} sur ${n}`,
	es: (i: number, n: number) => `Cita ${i} de ${n}`,
} as const;

async function openAbout(page: Page, locale: Locale) {
	await page.goto(aboutPath(locale));
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
	await page.evaluate(() => document.fonts.ready);
}

test.beforeEach(async ({ page }) => {
	await blockExternalRequests(page);
	await page.route('**/api/weather*', (route) => route.fulfill({ json: { temp: 24, condition: 'clear sky', icon: '01d' } }));
});

test.describe('About page structure, outline, CTA, and CSP', () => {
	test('renders all bento cells, clean heading outline, drawn rules, and zero CSP violations across locales', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Locale outline and CSP check runs once on desktop.');
		await page.addInitScript(() => {
			const violations: object[] = [];
			Object.assign(window, { cspViolations: violations });
			document.addEventListener('securitypolicyviolation', (event) =>
				violations.push({ blocked: event.blockedURI, directive: event.violatedDirective }),
			);
		});

		for (const locale of LOCALES) {
			await openAbout(page, locale);
			const about = page.getByTestId('page-about');
			await expect(about).toBeVisible();
			await expect(about).toHaveAttribute('data-slot', 'page-section');
			await expect(page.locator('main [data-slot="page-section-boundary"]')).toHaveCount(0);
			await expect(page.locator('main [data-slot="stop-label"]')).toHaveCount(0);
			await expect(page.locator('[data-slot="footer-hazard-edge"]')).toHaveCount(1);

			for (const id of [
				'about-identity', 'about-metrics', 'about-method', 'about-education', 'about-testimonials',
				'about-languages', 'about-interests', 'about-polaroids', 'about-weather', 'about-train', 'about-cta',
			]) {
				await expect(page.getByTestId(id)).toBeVisible();
			}

			const rules = page.locator('main [data-slot="separator"]');
			await expect(rules).toHaveCount(aboutPageContent.methodology.length + 1);
			for (const rule of await rules.all()) await expect(rule).toHaveAttribute('data-variant', 'hand-drawn');
			await expect(page.locator('[data-testid="about-cta"] [data-slot="separator"]')).toHaveCount(0);
			await expect(page.locator('main [data-slot="terminal-panel"]')).toHaveClass(/terminal-rule-line/);

			// Heading outline: one sentence-case h1 followed by h2 card headings.
			const h1 = page.locator('h1');
			await expect(h1).toHaveCount(1);
			await expect(h1).toHaveText(resolveLocale(aboutPageContent.identity.title, locale));
			expect(await h1.evaluate((el) => getComputedStyle(el).textTransform)).toBe('none');
			const expectedH2 = Object.keys(aboutPageContent.stopLabels).length - 1;
			await expect(page.locator('h2[data-slot="card-heading"]')).toHaveCount(expectedH2);
			await expect(page.locator('h3, h4, h5, h6')).toHaveCount(0);
			expect(await page.evaluate(() => document.querySelector('h1, h2, h3, h4, h5, h6')?.tagName)).toBe('H1');

			for (const selector of ['.school', '.program', '.flag-label', 'blockquote']) {
				const items = about.locator(selector);
				expect(await items.count()).toBeGreaterThan(0);
				for (const text of await items.allTextContents()) expect(text.trim().length).toBeGreaterThan(0);
			}
			for (const id of ['about-education', 'about-polaroids']) {
				const images = page.getByTestId(id).locator('img');
				expect(await images.count()).toBeGreaterThan(0);
				for (const img of await images.all()) {
					expect(await img.getAttribute('src')).toBeTruthy();
					expect(await img.getAttribute('alt')).not.toBeNull();
				}
			}

			// Quote dots are labelled slide buttons with aria-current and non-mono/non-yellow author.
			const testimonials = page.getByTestId('about-testimonials');
			const total = aboutPageContent.testimonials.length;
			await expect(testimonials.getByRole('tab')).toHaveCount(0);
			for (let i = 1; i <= total; i++) {
				await expect(testimonials.getByRole('button', { name: QUOTE[locale](i, total), exact: true })).toHaveCount(1);
			}
			const dots = testimonials.getByTestId('about-quote-dot');
			await expect(dots.first()).toHaveAttribute('aria-current', 'true');
			await testimonials.getByRole('button', { name: resolveLocale(aboutPageContent.labels.testimonialsNextAria, locale), exact: true }).click();
			await expect(dots.nth(1)).toHaveAttribute('aria-current', 'true');
			const author = testimonials.getByTestId('about-quote-author').nth(1);
			await expect(author).toHaveText(aboutPageContent.testimonials[1]!.author);
			const accentText = await tokenColor(page, 'var(--accent-text)');
			const authorStyle = await author.evaluate((el) => ({ family: getComputedStyle(el).fontFamily, color: getComputedStyle(el).color }));
			expect(authorStyle.family).not.toMatch(/mono/i);
			expect(authorStyle.color).not.toBe(accentText);

			// Contact CTA card: real links, no fake shell prompt.
			const cta = page.getByTestId('about-cta');
			await cta.scrollIntoViewIfNeeded();
			await expect(cta.getByRole('heading', { level: 2 })).toHaveText({ en: 'Get in touch', fr: 'Me joindre', es: 'Ponte en contacto' }[locale]);
			const links = cta.getByTestId('about-contact-link');
			await expect(links).toHaveCount(3);
			expect(await links.evaluateAll((nodes) => nodes.map((n) => n.getAttribute('href')))).toEqual([
				'mailto:contact@yesid.dev',
				'https://github.com/mgkdante',
				'https://www.linkedin.com/in/otaloray/',
			]);
			for (const line of contactLines(aboutPageContent.cta.lines, locale)) {
				if (line.kind === 'text') await expect(cta.getByText(line.text, { exact: true })).toBeVisible();
				else await expect(cta.getByRole('link', { name: line.display.join('') })).toBeVisible();
			}
			await expect(cta).not.toContainText(aboutPageContent.cta.command);
			const primary = await tokenColor(page, 'var(--primary)');
			for (const link of await links.all()) {
				const box = (await link.boundingBox())!;
				expect(box.height).toBeGreaterThanOrEqual(44);
				await expect(link).toHaveCSS('color', primary);
				await expect(link).toHaveCSS('text-decoration-line', /underline/);
			}
			await expect(cta.getByTestId('about-cta-button')).toHaveAttribute('href', locale === 'en' ? '/contact' : `/${locale}/contact`);

			await nextFrames(page, 2);
			expect(await page.evaluate(() => Reflect.get(window, 'cspViolations')), locale).toEqual([]);
		}
	});

	test('hover: static cards stay still, CTA lifts 1px with no glow, and reduced motion snaps train @theme @motion', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'reduced-motion', 'Desktop hover and reduced-motion checks.');
		if (testInfo.project.name === 'desktop') {
			await page.emulateMedia({ reducedMotion: 'no-preference' });
			await openAbout(page, 'en');
			const look = (testId: string) =>
				page.getByTestId(testId).evaluate((el) => {
					const s = getComputedStyle(el);
					return { border: s.borderTopColor, transform: s.transform, shadow: s.boxShadow };
				});
			for (const testId of ['about-identity', 'about-metrics', 'about-testimonials', 'about-method', 'about-education', 'about-languages', 'about-interests', 'about-polaroids', 'about-weather', 'about-train']) {
				const card = page.getByTestId(testId);
				await card.scrollIntoViewIfNeeded();
				const before = await look(testId);
				await card.hover({ position: { x: 4, y: 4 } });
				await nextFrames(page, 4);
				expect(await look(testId), `${testId} stays still on hover`).toEqual(before);
				await page.mouse.move(0, 0);
			}
			const cta = page.getByTestId('about-cta');
			await cta.scrollIntoViewIfNeeded();
			const rest = await look('about-cta');
			await cta.hover({ position: { x: 8, y: 8 } });
			await expect.poll(() => look('about-cta').then((v) => v.transform)).toBe('matrix(1, 0, 0, 1, 0, -1)');
			const hovered = await look('about-cta');
			expect(hovered.border).not.toBe(rest.border);
			expect(hovered.shadow).toBe(rest.shadow);
			expect(await page.getByTestId('about-train-button').locator('svg').evaluate((el) => getComputedStyle(el).filter)).toBe('none');
			expect(
				await page.getByTestId('page-about').evaluate(
					(root) => [...root.querySelectorAll('*')].filter((el) => /radial-gradient/.test(getComputedStyle(el).backgroundImage) && !el.closest('[data-testid="about-weather"]')).length,
				),
			).toBe(0);
		}

		// Under reduced motion, train bob is suppressed and train snaps to rocket without tweening.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await openAbout(page, 'en');
		const train = page.getByTestId('about-train-button');
		await expect(train).toBeVisible();
		expect(await train.locator('svg path').count()).toBeGreaterThan(0);
		await expect.poll(() => train.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
		await train.click();
		await expect(train).toHaveAttribute('aria-pressed', 'true');
		const shape = () => train.locator('svg path').first().getAttribute('d');
		const first = await shape();
		await nextFrames(page, 2);
		expect(await shape()).toBe(first);
	});
});

test.describe('About metrics, prose sizing, languages, and interests', () => {
	async function metricsGeometry(page: Page) {
		return page.getByTestId('about-metrics').evaluate((card) => {
			const rect = (el: Element) => {
				const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
				return { left, right, top, bottom, width, height };
			};
			const text = (el: Element) => {
				const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
				const words = [];
				const lines = [];
				while (walker.nextNode()) {
					const node = walker.currentNode;
					for (const match of node.textContent!.matchAll(/\S+/gu)) {
						const range = document.createRange();
						range.setStart(node, match.index!);
						range.setEnd(node, match.index! + match[0].length);
						words.push({ word: match[0], rects: [...range.getClientRects()] });
					}
					const range = document.createRange();
					range.selectNodeContents(node);
					lines.push(...[...range.getClientRects()].filter((r) => r.width > 0).map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom })));
				}
				return { ...rect(el), align: getComputedStyle(el).textAlign, fontSize: parseFloat(getComputedStyle(el).fontSize), words, lines };
			};
			const panel = card.querySelector<HTMLElement>('[data-testid="about-metrics-quadrants"]')!;
			const facts = [...card.querySelectorAll('li')];
			return {
				card: rect(card),
				cell: rect(card.closest('.area-metrics')!),
				panel: rect(panel),
				contentScroll: { x: panel.scrollWidth - panel.clientWidth, y: panel.scrollHeight - panel.clientHeight },
				heading: rect(card.querySelector('h2')!),
				facts: facts.map((fact) => {
					const figure = fact.querySelector('b')!;
					return {
						...text(fact),
						color: getComputedStyle(fact).color,
						figure: { text: figure.textContent, weight: Number(getComputedStyle(figure).fontWeight), color: getComputedStyle(figure).color },
					};
				}),
			};
		});
	}

	test('Fun Facts quadrants, prose height, and tablet word-wrap hold across breakpoints and 200% zoom', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit responsive geometry sweep runs once on desktop.');
		test.setTimeout(60_000);
		await page.emulateMedia({ reducedMotion: 'reduce' });

		for (const locale of LOCALES) {
			await openAbout(page, locale);
			const foreground = await tokenColor(page, 'var(--foreground)');
			const accentText = await tokenColor(page, 'var(--accent-text)');

			for (const width of [320, 390, 640, 768, 1024, 1440]) {
				await page.setViewportSize({ width, height: 900 });
				const state = await metricsGeometry(page);
				expect(state.facts).toHaveLength(4);
				expect(state.facts.map((f) => f.figure.text)).toEqual(aboutPageContent.metrics.map((m) => m.value));
				if (width >= 1280) expect(state.card.height).toBeLessThanOrEqual(300);
				expect(state.panel.left).toBeGreaterThanOrEqual(state.card.left);
				expect(state.panel.right).toBeLessThanOrEqual(state.card.right + 0.5);
				expect(Math.abs(state.panel.left - state.card.left - (state.card.right - state.panel.right))).toBeLessThanOrEqual(1);
				expect(state.contentScroll.x).toBeLessThanOrEqual(1);
				expect(state.contentScroll.y).toBeLessThanOrEqual(1);
				expect(state.heading.bottom).toBeLessThanOrEqual(state.panel.top + 0.5);

				const centreX = state.panel.left + state.panel.width / 2;
				const centreY = state.panel.top + state.panel.height / 2;
				for (const i of [0, 2]) expect(state.facts[i]!.right).toBeLessThanOrEqual(centreX - 1);
				for (const i of [1, 3]) expect(state.facts[i]!.left).toBeGreaterThanOrEqual(centreX + 1);
				for (const i of [0, 1]) expect(state.facts[i]!.bottom).toBeLessThanOrEqual(centreY - 1);
				for (const i of [2, 3]) expect(state.facts[i]!.top).toBeGreaterThanOrEqual(centreY + 1);
				for (const fact of state.facts) {
					expect(fact.fontSize).toBeGreaterThanOrEqual(16);
					expect(fact.figure.weight).toBeGreaterThanOrEqual(700);
					expect(fact.figure.color).toBe(foreground);
					expect(fact.color).not.toBe(accentText);
					for (const word of fact.words) expect(word.rects).toHaveLength(1);
				}
			}

			// 200% zoom stays inside card bounds.
			for (const width of [320, 1440]) {
				await page.setViewportSize({ width, height: 900 });
				await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
				const enlarged = await metricsGeometry(page);
				expect(enlarged.panel.bottom).toBeLessThanOrEqual(enlarged.card.bottom + 0.5);
				expect(enlarged.card.bottom).toBeLessThanOrEqual(enlarged.cell.bottom + 0.5);
				expect(enlarged.contentScroll.x).toBeLessThanOrEqual(1);
				for (const fact of enlarged.facts) expect(fact.fontSize).toBeGreaterThanOrEqual(32);
				await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
			}

			// Tablet range (500..1023px): no word breaks mid-word.
			const selectors = '[data-slot="card-heading"], .belief-title, .belief-text, .school, .program, [data-testid="about-metrics"] li, .flag-label, .strip-label, [data-testid="about-contact-lines"] li';
			for (const width of [500, 640, 768, 900, 1023]) {
				await page.setViewportSize({ width, height: 1024 });
				const split = await page.getByTestId('page-about').evaluate((root, sel) => {
					const out: string[] = [];
					for (const element of root.querySelectorAll(sel)) {
						const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
						while (walker.nextNode()) {
							const node = walker.currentNode;
							if ((node.parentElement as HTMLElement).closest('.sr-only')) continue;
							for (const match of (node.textContent ?? '').matchAll(/[\p{L}\p{N}'’]+/gu)) {
								const range = document.createRange();
								range.setStart(node, match.index!);
								range.setEnd(node, match.index! + match[0].length);
								const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
								if (lines.size > 1) out.push(match[0]);
							}
						}
					}
					return out;
				}, selectors);
				expect(split, `${locale} ${width}px split words`).toEqual([]);
			}
		}

		// Prose cards grow intrinsically and quote card height stays constant across quotes.
		await page.setViewportSize({ width: 1280, height: 600 });
		await openAbout(page, 'en');
		for (const control of await page.getByTestId('about-quote-controls').locator('button').all()) {
			const box = (await control.boundingBox())!;
			expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
		}
		for (const id of ['about-identity', 'about-method']) {
			const sizes = await page.getByTestId(id).locator('p').evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
			expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
		}
		const quoteCard = page.getByTestId('about-testimonials');
		const baseline = await quoteCard.evaluate((el) => ({
			height: el.getBoundingClientRect().height,
			controls: el.querySelector('[data-testid="about-quote-controls"]')!.getBoundingClientRect().top - el.getBoundingClientRect().top,
		}));
		for (const dot of await quoteCard.getByTestId('about-quote-dot').all()) {
			await dot.click();
			await expect(dot).toHaveAttribute('aria-current', 'true');
			const h = await quoteCard.evaluate((el) => el.getBoundingClientRect().height);
			expect(Math.abs(h - baseline.height)).toBeLessThanOrEqual(1);
		}
		for (const id of ['about-quote-body', 'about-identity-scroll', 'about-method-scroll']) {
			const body = page.getByTestId(id);
			await body.evaluate((el) => {
				const p = document.createElement('p');
				p.textContent = 'Representative longer localized prose with changing details. '.repeat(20);
				(el.querySelector('blockquote') ?? el).append(p);
			});
			expect(await body.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
		}
	});

	async function verifyCreditPopover(page: Page, section: Locator, credit: string, touch: boolean) {
		const info = section.getByTestId('interest-credit-trigger');
		await expect(info).toHaveCount(1);
		expect(await info.evaluate((node) => node.closest('[aria-pressed]'))).toBeNull();
		const box = (await info.boundingBox())!;
		expect(box.width).toBeGreaterThanOrEqual(44);
		expect(box.height).toBeGreaterThanOrEqual(44);
		const activate = () => (touch ? info.tap() : info.click());
		await info.focus();
		await page.keyboard.press('Enter');
		const popover = page.getByTestId('interest-credit-box');
		await expect(popover).toBeVisible();
		await expect(popover).toHaveAttribute('data-slot', 'popover-content');
		await expect(popover).toBeFocused();
		await expect(popover).toHaveText(credit);
		expect((await new AxeBuilder({ page }).include('[data-testid="about-interests"]').include('[data-testid="interest-credit-box"]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
		await page.keyboard.press('Escape');
		await expect(popover).toHaveCount(0);
		await expect(info).toBeFocused();
		await activate();
		await expect(popover).toBeVisible();
		await activate();
		await expect(popover).toHaveCount(0);
	}

	test('interests selection, credit popover, languages card, and whole-word label fit across locales', async ({ page }, testInfo) => {
		test.skip(!['desktop', 'phone'].includes(testInfo.project.name), 'Runs on desktop and phone.');
		const touch = Boolean(testInfo.project.use.hasTouch);
		await page.emulateMedia({ reducedMotion: 'reduce' });

		for (const locale of testInfo.project.name === 'desktop' ? LOCALES : (['en'] as const)) {
			await openAbout(page, locale);
			// Languages card: heading over flags, no overlap with flag labels, >=13px names, aria-pressed toggle.
			const langCard = page.getByTestId('about-languages');
			await langCard.scrollIntoViewIfNeeded();
			await expect(langCard.getByRole('heading', { level: 2 })).toHaveText(sentenceCase(resolveLocale(aboutPageContent.stopLabels.clients, locale), locale));
			const langGeom = await langCard.evaluate((node) => {
				const box = node.getBoundingClientRect();
				const heading = node.querySelector('h2')!.getBoundingClientRect();
				const flag = node.querySelector('[data-testid="about-language-flag"]')!.getBoundingClientRect();
				const labels = [...node.querySelectorAll('.flag-label')].map((l) => l.getBoundingClientRect().toJSON());
				return { box: box.toJSON(), heading: heading.toJSON(), flag: flag.toJSON(), labels };
			});
			expect(langGeom.flag.top - langGeom.box.top).toBeLessThanOrEqual(3);
			expect(langGeom.heading.bottom).toBeGreaterThan(langGeom.flag.top);
			for (const l of langGeom.labels) {
				const overlaps = langGeom.heading.left < l.right && langGeom.heading.right > l.left && langGeom.heading.top < l.bottom && langGeom.heading.bottom > l.top;
				expect(overlaps).toBe(false);
			}
			for (const size of await langCard.locator('.flag-label').evaluateAll((ns) => ns.map((n) => parseFloat(getComputedStyle(n).fontSize)))) {
				expect(size).toBeGreaterThanOrEqual(13);
			}
			await langCard.getByTestId('about-language-flag').nth(1).click();
			await expect(langCard.getByTestId('about-language-flag').nth(1)).toHaveAttribute('aria-pressed', 'true');

			// Interests card: Transit selected by default, stable height, keyboard & pointer selection, credit popovers.
			const section = page.getByTestId('about-interests');
			await section.scrollIntoViewIfNeeded();
			const photos = section.locator('button[aria-pressed]');
			const ids = aboutPageContent.interests.map((item) => item.id);
			const transit = ids.indexOf('transit');
			const space = ids.indexOf('space');
			const food = ids.indexOf('food');
			const beforeHeight = await section.evaluate((n) => n.getBoundingClientRect().height);

			await expect(photos.nth(transit)).toHaveAttribute('aria-pressed', 'true');
			await expect(section.getByRole('button', { pressed: true })).toHaveCount(1);
			await expect(section.getByTestId('interest-credit-trigger')).toHaveAccessibleName(resolveLocale(siteLabels.a11y.photoCredit!, locale));
			await verifyCreditPopover(page, section, 'Harrison Keely · CC BY 4.0', touch);

			await (touch ? photos.nth(food).tap() : photos.nth(food).click());
			await expect(photos.nth(food)).toHaveAttribute('aria-pressed', 'true');
			await expect(section.getByTestId('interest-credit-trigger')).toHaveCount(0);

			await (touch ? photos.nth(space).tap() : photos.nth(space).click());
			await expect(photos.nth(space)).toHaveAttribute('aria-pressed', 'true');
			await verifyCreditPopover(page, section, 'NASA', touch);
			expect(Math.abs((await section.evaluate((n) => n.getBoundingClientRect().height)) - beforeHeight)).toBeLessThanOrEqual(1);

			// Whole-word labels fit every strip without mid-word breaks.
			if (testInfo.project.name === 'desktop') {
				for (const width of [320, 390, 1440]) {
					await page.setViewportSize({ width, height: 900 });
					const frame = (await section.boundingBox())!;
					for (const item of aboutPageContent.interests) {
						const name = resolveLocale(item.label, locale);
						const button = section.getByRole('button', { name, exact: true });
						const box = (await button.boundingBox())!;
						expect(box.x).toBeGreaterThanOrEqual(frame.x - 1);
						expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
						expect(box.width).toBeGreaterThanOrEqual(44);
						expect(box.height).toBeGreaterThanOrEqual(44);
						const split = await button.getByText(name, { exact: true }).evaluate((el) => {
							const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
							let bad = 0;
							while (walker.nextNode()) {
								const node = walker.currentNode;
								for (const match of (node.textContent ?? '').matchAll(/\S+/gu)) {
									const range = document.createRange();
									range.setStart(node, match.index!);
									range.setEnd(node, match.index! + match[0].length);
									const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top * 2)));
									if (lines.size > 1) bad++;
								}
							}
							return bad;
						});
						expect(split, `${locale} ${width}px "${name}"`).toBe(0);
					}
				}
				await page.setViewportSize({ width: 1440, height: 900 });
			}
		}

		// Home teaser shares Transit default selection and sibling credit control.
		await page.goto('/');
		const homeInterests = page.getByTestId('home-about-teaser').getByTestId('about-interests');
		await homeInterests.scrollIntoViewIfNeeded();
		const transitIdx = aboutPageContent.interests.findIndex((item) => item.id === 'transit');
		await expect(homeInterests.locator('button[aria-pressed]').nth(transitIdx)).toHaveAttribute('aria-pressed', 'true');
		await verifyCreditPopover(page, homeInterests, 'Harrison Keely · CC BY 4.0', touch);
	});
});
