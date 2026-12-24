import { expect, test, type Page } from '@playwright/test';
import { closerContent } from '../src/lib/content/site-content';
import { AVAILABLE_LOCALES as PUBLISHED_LOCALES, DEFAULT_LOCALE, resolveLocale } from '../src/lib/utils/locale';

/** Measure from the kit section boundary's bottom edge, not an inner content wrapper. */
function measureCloserGap(page: Page) {
	return page.evaluate(() => {
		const cta = document.querySelector('[data-testid="home-cta-band"]')!;
		const closer = document.querySelector('[data-testid="closer-section"]')!;
		const section = closer.closest('[data-slot="page-section"]')!;
		const ctaDivider = cta.closest('[data-slot="page-section"]')!.previousElementSibling!;
		const divider = section.previousElementSibling!;
		for (const edge of [ctaDivider, divider]) {
			if (edge.getAttribute('data-slot') !== 'page-section-boundary' || edge.getAttribute('data-variant') !== 'hand-drawn') {
				throw new Error('Expected the kit hand-drawn divider immediately before the section');
			}
		}
		const ink = (heading: Element, firstLine: Element = heading) => {
			const style = getComputedStyle(firstLine);
			const walker = document.createTreeWalker(firstLine, NodeFilter.SHOW_TEXT);
			let text = '', lineTop: number | undefined;
			let node: Node | null;
			lines: while ((node = walker.nextNode())) {
				for (let i = 0; i < node.textContent!.length; i++) {
					const range = document.createRange();
					range.setStart(node, i); range.setEnd(node, i + 1);
					const rect = range.getBoundingClientRect();
					if (!rect.width || (!text && !node.textContent![i]!.trim())) continue;
					lineTop ??= rect.top;
					if (rect.top > lineTop + 1) break lines;
					text += node.textContent![i];
				}
			}
			const height = heading.getBoundingClientRect().height;
			const marker = document.createElement('span');
			marker.style.cssText = 'display:inline-block;width:0;height:0;padding:0;margin:0;border:0;vertical-align:baseline;align-self:baseline';
			firstLine.prepend(marker);
			const baseline = marker.getBoundingClientRect().top;
			const probeHeight = heading.getBoundingClientRect().height;
			marker.remove();
			if (Math.abs(probeHeight - height) > 0.1) throw new Error('Baseline probe changed heading geometry');
			const context = document.createElement('canvas').getContext('2d')!;
			context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
			context.letterSpacing = style.letterSpacing;
			return { top: baseline - context.measureText(text).actualBoundingBoxAscent, baseline, font: style.fontSize, lineHeight: style.lineHeight };
		};
		const heading = cta.querySelector('.band-heading')!;
		const ctaInk = ink(heading, heading.querySelector('.band-line')!);
		const railTitle = section.querySelector('[data-slot="rail-title"]')!;
		const stacked = getComputedStyle(railTitle.querySelector('h2')!).writingMode === 'horizontal-tb';
		const first = stacked ? railTitle.querySelector('h2')! : closer.querySelector('[data-closer-board]')!;
		const firstInk = stacked ? ink(first) : null;
		const board = closer.querySelector('[data-closer-board]')!;
		return {
			ctaGap: heading.getBoundingClientRect().top - ctaDivider.getBoundingClientRect().bottom,
			ctaInkGap: ctaInk.top - ctaDivider.getBoundingClientRect().bottom,
			ctaFont: ctaInk.font, ctaLineHeight: ctaInk.lineHeight,
			ctaPadding: getComputedStyle(cta.querySelector('.cta-band')!).paddingTop,
			terminusGap: first.getBoundingClientRect().top - divider.getBoundingClientRect().bottom,
			terminusInkGap: firstInk ? firstInk.top - divider.getBoundingClientRect().bottom : null,
			first: stacked ? 'heading' : 'board',
			boardDividerGap: board.getBoundingClientRect().top - divider.getBoundingClientRect().bottom,
			sharedHeadingGap: stacked ? board.getBoundingClientRect().top - first.getBoundingClientRect().bottom : null,
			railTitleGap: parseFloat(getComputedStyle(railTitle.parentElement!).marginBottom),
		};
	});
}

// All explicit viewport/locale matrices run once on desktop to avoid 6x project multiplication.
test.beforeEach(({}, testInfo) => {
	test.skip(testInfo.project.name !== 'desktop', 'Explicit closer geometry and locale matrix runs once on desktop.');
});

const GEOMETRY_VIEWPORTS = [
	{ width: 360, height: 640 },
	{ width: 390, height: 844 },
	{ width: 768, height: 1024 },
	{ width: 1024, height: 900 },
	{ width: 1440, height: 900 },
];

for (const locale of PUBLISHED_LOCALES) {
	test(`${locale}: terminus matches CTA divider gap, finishes cleanly, and survives mid-reveal reload`, async ({ page }) => {
		test.setTimeout(90_000);
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		for (const viewport of GEOMETRY_VIEWPORTS) {
			await page.goto('about:blank');
			await page.setViewportSize(viewport);
			await page.goto(locale === DEFAULT_LOCALE ? '/' : `/${locale}`);
			await expect(page.locator('[data-slot="rail-title"]').first()).toBeAttached();
			await page.evaluate(() => document.fonts.ready);
			const section = page.getByTestId('closer-section');
			const board = page.getByTestId('closer-board');
			const groundFloor = page.locator('[data-slot="construction-ground-floor"]');
			const props = page.locator('[data-slot="construction-props"]');
			const readProgress = () => groundFloor.evaluate((el) => Number(el.style.getPropertyValue('--ground-progress')));

			await expect(groundFloor).toHaveAttribute('data-revealed', 'false');
			await section.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top));
			await expect(board).toHaveCSS('opacity', '1');
			await expect.poll(() => board.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);

			const dividerGeometry = await measureCloserGap(page);
			expect.soft(dividerGeometry.ctaGap).toBeCloseTo(64, 1);
			expect.soft(dividerGeometry.terminusGap).toBeCloseTo(dividerGeometry.ctaGap, 1);
			if (viewport.width < 1024) {
				expect.soft(dividerGeometry.sharedHeadingGap).toBeCloseTo(dividerGeometry.railTitleGap, 1);
			}

			await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
			await expect.poll(readProgress).toBe(1);
			await expect(groundFloor).not.toHaveAttribute('data-revealed', 'false');
			await expect
				.poll(() =>
					props
						.locator('[data-construction-prop] > svg')
						.evaluateAll((els) => Math.max(...els.map((el) => Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)))),
				)
				.toBeLessThan(0.1);
			await expect
				.poll(() => page.locator('[data-slot="construction-ground"]').evaluate((el) => Math.abs(el.getBoundingClientRect().height - (innerWidth < 768 ? 100 : 240))))
				.toBeLessThan(0.1);
			await expect
				.poll(() => page.locator('.closer-note path').evaluateAll((paths) => paths.every((p) => getComputedStyle(p).strokeDashoffset === '0px')))
				.toBe(true);

			const scene = await section.evaluate((el) => {
				const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON();
				return {
					board: rect('[data-closer-board]'),
					cta: rect('[data-testid="closer-cta"]'),
					note: rect('.closer-note'),
					lamp: rect('[data-slot="closer-floodlight"] svg'),
					props: [...el.querySelectorAll('[data-construction-prop] > svg')].map((svg) => svg.getBoundingClientRect().toJSON()),
					bottom: el.getBoundingClientRect().bottom,
				};
			});
			const overlaps = (a: typeof scene.board, b: typeof scene.board) =>
				a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
			for (const art of [scene.note, scene.lamp, ...scene.props]) {
				expect(overlaps(art, scene.board) || overlaps(art, scene.cta)).toBe(false);
				expect(art.left).toBeGreaterThanOrEqual(-1);
				expect(art.right).toBeLessThanOrEqual(viewport.width + 1);
				expect(art.bottom).toBeLessThanOrEqual(scene.bottom + 1);
			}
			const floor = [scene.lamp, ...scene.props].sort((a, b) => a.left - b.left);
			floor.slice(1).forEach((art, i) => expect(art.left).toBeGreaterThanOrEqual(floor[i]!.right - 1));
			expect(Math.abs(scene.bottom - scene.lamp.bottom)).toBeLessThanOrEqual(1);
			const propsTop = Math.min(...scene.props.map((art) => art.top));
			if (viewport.width >= 768) expect(propsTop - scene.cta.bottom).toBeLessThanOrEqual(80);
			else expect(propsTop - scene.note.bottom).toBeLessThanOrEqual(16);

			if (viewport.width === 1440) {
				// Mid-reveal reload preserves scroll anchor and progress.
				await groundFloor.evaluate((el) => {
					const vh = document.documentElement.clientHeight;
					const footerTopDoc = el.getBoundingClientRect().bottom + scrollY;
					const range = Math.min(vh * 0.25, Math.max(48, document.documentElement.scrollHeight - footerTopDoc - vh * 0.05));
					const targetBottom = vh * 0.95 - range * 0.5;
					window.scrollBy(0, el.getBoundingClientRect().bottom - targetBottom);
				});
				await expect.poll(readProgress).toBeCloseTo(0.5, 2);
				const beforeReload = await page.evaluate(() => scrollY);
				await page.reload();
				await expect.poll(() => page.evaluate((y) => Math.abs(scrollY - y), beforeReload)).toBeLessThanOrEqual(2);
				await expect.poll(readProgress).toBeCloseTo(0.5, 2);
			}
		}
	});
}

test('props and beam ease through scroll reversals, stay flush with hazard stripe, and honor reduced motion', async ({ page }) => {
	test.setTimeout(90_000);
	for (const viewport of [
		{ width: 390, height: 844 },
		{ width: 820, height: 900 },
		{ width: 1440, height: 900 },
	]) {
		await page.goto('about:blank');
		await page.setViewportSize(viewport);
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.goto('/');
		await page.evaluate(() => document.fonts.ready);
		const groundFloor = page.locator('[data-slot="construction-ground-floor"]');
		const props = page.locator('[data-slot="construction-props"]');
		const readProgress = () => groundFloor.evaluate((el) => Number(el.style.getPropertyValue('--ground-progress')));
		await expect(groundFloor).toHaveAttribute('data-revealed', 'false');

		const moveTo = (fraction: number) =>
			groundFloor.evaluate((el, target) => {
				window.scrollBy(0, Math.ceil(el.getBoundingClientRect().bottom - innerHeight * target));
			}, fraction);
		const waitSettled = () =>
			expect
				.poll(() =>
					props.locator('[data-construction-prop] > svg').evaluateAll((els) => {
						const progress = Number(document.querySelector<HTMLElement>('[data-slot="construction-ground-floor"]')!.style.getPropertyValue('--ground-progress'));
						return Math.max(...els.map((el) => Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 - (1 - progress) * el.getBoundingClientRect().height)));
					}),
				)
				.toBeLessThan(0.1);

		const measureFloor = () =>
			page.evaluate(() => {
				const stages = [...document.querySelectorAll('[data-slot="construction-ground-floor"], [data-slot="construction-ground-stage"]')].map(
					(el) => el.getBoundingClientRect().bottom,
				);
				const propClips = [...document.querySelectorAll('[data-construction-prop]')].map((el) => el.getBoundingClientRect().bottom);
				const stripe = document.querySelector('[data-slot="footer-hazard-edge"]')!.getBoundingClientRect();
				const footer = document.querySelector('[data-testid="footer"]')!;
				const footerRect = footer.getBoundingClientRect();
				const footerSurfaceTop = footer.querySelector('.footer-columns')!.getBoundingClientRect().top;
				return {
					stages,
					propClips,
					hazardStripeTop: stripe.top,
					hazardStripeBottom: stripe.bottom,
					footerTop: footerRect.top,
					footerDocumentTop: footerRect.top + scrollY,
					footerSurfaceTop,
					footerBackground: getComputedStyle(footer).backgroundColor,
					scrollHeight: document.documentElement.scrollHeight,
				};
			});

		await moveTo(0.98);
		await waitSettled();
		const baseline = await measureFloor();
		expect(baseline.stages.length).toBeGreaterThanOrEqual(2);
		for (const stageBottom of baseline.stages) expect(Math.abs(baseline.hazardStripeTop - stageBottom)).toBeLessThanOrEqual(0.5);
		for (const propBottom of baseline.propClips) expect(Math.abs(baseline.hazardStripeTop - propBottom)).toBeLessThanOrEqual(0.5);
		expect(Math.abs(baseline.footerSurfaceTop - baseline.hazardStripeBottom)).toBeLessThanOrEqual(0.5);
		expect(Math.abs(baseline.footerTop - baseline.hazardStripeTop)).toBeLessThanOrEqual(0.5);
		expect(baseline.footerBackground).not.toMatch(/^(transparent|rgba\(0,\s*0,\s*0,\s*0\))$/);

		// Moving props track scroll directly without transition lag; the beam eases through scroll reversals.
		for (const [fraction, from, to] of [
			[0.7, 0, 1],
			[0.98, 1, 0],
			[0.7, 0, 1],
		] as const) {
			const samples = await groundFloor.evaluate(async (el, target) => {
				window.scrollBy(0, Math.ceil(el.getBoundingClientRect().bottom - innerHeight * target));
				window.dispatchEvent(new Event('scroll'));
				await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
				const artwork = [...document.querySelectorAll('[data-construction-prop] > svg')];
				artwork.forEach((svg) => getComputedStyle(svg).transform);
				const transitions = artwork.flatMap((svg) =>
					svg.getAnimations().filter((a): a is CSSTransition => a instanceof CSSTransition && a.transitionProperty === 'transform'),
				);
				const beam = document.querySelector('.closer-beam')!;
				getComputedStyle(beam).scale;
				const beamTransitions = beam.getAnimations().filter((a): a is CSSTransition => a instanceof CSSTransition && a.transitionProperty === 'scale');
				beamTransitions.forEach((a) => a.pause());
				const positions = [0, 0.5, 1].map((f) => {
					beamTransitions.forEach((a) => { a.currentTime = Number(a.effect!.getTiming().duration) * f; });
					return {
						props: artwork.map((svg) => 1 - new DOMMatrixReadOnly(getComputedStyle(svg).transform).m42 / svg.getBoundingClientRect().height),
						beamScale: Number(getComputedStyle(beam).scale.split(' ').at(-1)),
					};
				});
				beamTransitions.forEach((a) => a.finish());
				return { count: transitions.length, beamCount: beamTransitions.length, positions };
			}, fraction);
			expect(samples.count).toBe(0);
			for (const pos of samples.positions[0]!.props) expect(pos).toBeCloseTo(to, 2);
			expect(samples.beamCount).toBe(1);
			expect(samples.positions[0]!.beamScale).toBeCloseTo(from, 2);
			expect(samples.positions[1]!.beamScale).toBeGreaterThan(0);
			expect(samples.positions[1]!.beamScale).toBeLessThan(1);
			expect(samples.positions[2]!.beamScale).toBeCloseTo(to, 2);
		}

		// Verify fixed scroll height, footer immobility, and transparent ground revealing site-grid.
		await moveTo(0.66);
		await expect.poll(readProgress).toBe(1);
		await waitSettled();
		const settledSample = await measureFloor();
		expect(settledSample.scrollHeight).toBe(baseline.scrollHeight);
		expect(Math.abs(settledSample.footerDocumentTop - baseline.footerDocumentTop)).toBeLessThanOrEqual(0.5);

		if (viewport.width === 390) {
			const row = await page.evaluate(() =>
				[...document.querySelectorAll('[data-construction-prop] > svg'), document.querySelector('[data-slot="closer-floodlight"] svg')!]
					.map((svg) => ({ name: (svg.parentElement as HTMLElement).dataset.constructionProp ?? 'lamp', ...svg.getBoundingClientRect().toJSON() }))
					.sort((a, b) => a.left - b.left),
			);
			expect(row.map((box) => box.name)).toEqual(['balise', 'sign', 'lamp', 'helmet', 'barricade']);
			const gaps = row.slice(1).map((box, i) => box.left - row[i]!.right);
			for (const gap of gaps) expect(Math.abs(gap - gaps[0]!)).toBeLessThanOrEqual(1);
		}

		const groundPainter = await page.locator('[data-slot="construction-ground"]').evaluate((ground) => {
			for (let element: Element | null = ground; element; element = element.parentElement) {
				const style = getComputedStyle(element);
				if (style.backgroundImage !== 'none' || !['transparent', 'rgba(0, 0, 0, 0)'].includes(style.backgroundColor)) {
					return element.tagName;
				}
			}
			return null;
		});
		expect(groundPainter).toBe('HTML');
		await expect(page.getByTestId('site-grid')).toHaveCSS('background-image', /linear-gradient/);

		// Reduced motion freezes props and beam instantly.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		for (const svg of await props.locator('[data-construction-prop] > svg').all()) {
			await expect(svg).toHaveCSS('transform', 'none');
			await expect(svg).toHaveCSS('transition-duration', '0s');
		}
		await expect(page.locator('.closer-beam')).toHaveCSS('scale', 'none');
		await expect(page.locator('.closer-beam')).toHaveCSS('transition-duration', '0s');
	}
});

test('closer is readable without JS, survives failed /svg/ requests, and writes scroll-driven ink per locale', async ({ browser, baseURL, page }) => {
	// No-JS readability across locales.
	const context = await browser.newContext({ baseURL, javaScriptEnabled: false, reducedMotion: 'no-preference' });
	const noJsPage = await context.newPage();
	try {
		for (const locale of PUBLISHED_LOCALES) {
			await noJsPage.goto(locale === DEFAULT_LOCALE ? '/' : '/' + locale);
			const note = noJsPage.getByRole('img', { name: resolveLocale(closerContent.closingLabel, locale), exact: true });
			await note.scrollIntoViewIfNeeded();
			expect(
				await note.locator('path').evaluateAll((paths) =>
					paths.every((p) => getComputedStyle(p).visibility === 'visible' && getComputedStyle(p).strokeDashoffset === '0px'),
				),
			).toBe(true);
			await expect(noJsPage.locator('[data-construction-prop]')).toHaveCount(4);
			await expect(noJsPage.locator('[data-slot="construction-floodlight"]')).toHaveAttribute('data-lit', 'true');
		}
	} finally {
		await context.close();
	}

	// Survives aborted /svg/** requests without making /svg/graffiti/ fetches.
	const graffitiRequests: string[] = [];
	page.on('request', (req) => {
		if (req.url().includes('/svg/graffiti/')) graffitiRequests.push(req.url());
	});
	await page.route('**/svg/**', (route) => route.abort());
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const locale of PUBLISHED_LOCALES) {
		await page.goto(locale === DEFAULT_LOCALE ? '/' : '/' + locale);
		const note = page.getByRole('img', { name: resolveLocale(closerContent.closingLabel, locale), exact: true });
		await note.scrollIntoViewIfNeeded();
		await expect(note).toBeVisible();
		await expect(page.getByRole('link', { name: resolveLocale(closerContent.cta.label, locale) })).toHaveAttribute(
			'href',
			locale === DEFAULT_LOCALE ? closerContent.cta.href : `/${locale}${closerContent.cta.href}`,
		);
	}
	expect(graffitiRequests).toEqual([]);
	await page.unroute('**/svg/**');

	// Scroll writes ending letter-by-letter across locales and retraces on scroll-back.
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	for (const locale of PUBLISHED_LOCALES) {
		await page.goto('about:blank');
		await page.goto(locale === DEFAULT_LOCALE ? '/' : '/' + locale);
		await expect(page.locator('[data-slot="construction-ground-floor"]')).toHaveAttribute('data-revealed', 'false');
		const at = async (position: number) => {
			await page.locator('[data-slot="construction-ground-floor"]').evaluate((el, bottom) => {
				document.scrollingElement!.scrollTop += el.getBoundingClientRect().bottom - innerHeight * bottom;
			}, 1.7 - position);
			return page.locator('.closer-note').evaluate(async (note) => {
				await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
				return {
					progress: Number(document.querySelector<HTMLElement>('[data-slot="construction-ground-floor"]')!.style.getPropertyValue('--ground-progress')),
					animations: note.getAnimations({ subtree: true }).length,
					ink: [...note.querySelectorAll('path')].map((p) => Number(getComputedStyle(p).opacity) && 1 - parseFloat(getComputedStyle(p).strokeDashoffset)),
				};
			});
		};
		const mid = await at(0.5);
		const late = await at(0.75);
		const end = await at(1.02);
		const back = await at(0.5);
		expect(mid.animations).toBe(0);
		expect(late.ink.reduce((a, b) => a + b, 0)).toBeGreaterThan(mid.ink.reduce((a, b) => a + b, 0));
		expect(end.ink.every((v) => v === 1)).toBe(true);
		expect(end.progress).toBe(1);
		expect(back.ink).toEqual(mid.ink);
	}

	// Delayed hydration hands off cleanly from SSR readable ink to scroll-driven ink.
	let resumeHydration!: () => void;
	const hydration = new Promise<void>((resolve) => { resumeHydration = resolve; });
	await page.route('**/_app/immutable/entry/app.*.js', async (route) => {
		await hydration;
		await route.continue();
	});
	try {
		await page.goto('/');
		const groundFloor = page.locator('[data-slot="construction-ground-floor"]');
		const ink = () =>
			page.locator('.closer-note path').evaluateAll((paths) =>
				paths.map((p) => Number(getComputedStyle(p).opacity) && 1 - parseFloat(getComputedStyle(p).strokeDashoffset)),
			);
		expect((await ink()).every((v) => v === 1)).toBe(true);
		resumeHydration();
		await expect(groundFloor).toHaveAttribute('data-revealed', 'false');
		await groundFloor.evaluate((el) => {
			document.scrollingElement!.scrollTop += el.getBoundingClientRect().bottom - innerHeight * 1.7;
		});
		await expect.poll(async () => (await ink()).every((v) => v === 0)).toBe(true);
	} finally {
		resumeHydration();
	}
});
