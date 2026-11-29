import { expect, test } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { measureCloserGap } from './helpers/closer-gap';

// Run the explicit locale/viewport matrix once, rather than once per device project.
test.skip(({ viewport }) => viewport?.width !== 1440, 'Explicit geometry matrix runs in desktop.');

const viewports = [
	{ width: 360, height: 640 }, { width: 390, height: 844 },
	{ width: 767, height: 900 }, { width: 768, height: 1024 },
	{ width: 820, height: 1180 }, { width: 1023, height: 900 },
	{ width: 1024, height: 900 }, { width: 1440, height: 900 },
	{ width: 1440, height: 1200 },
];

for (const locale of ['en', 'fr', 'es']) {
	for (const viewport of viewports) {
		test(`${locale} ${viewport.width}x${viewport.height} terminus matches the CTA divider gap and finishes before scroll ends`, async ({ page }, testInfo) => {
			await page.setViewportSize(viewport);
			await page.emulateMedia({ reducedMotion: 'no-preference' });
			await page.goto(locale === 'en' ? '/' : `/${locale}`);
			await expect(page.locator('[data-slot="rail-title"]').first()).toBeAttached();
			await page.evaluate(() => document.fonts.ready);
			const section = page.getByTestId('closer-section');
			const board = page.getByTestId('closer-board');
			const groundFloor = page.locator('[data-slot="construction-ground-floor"]');
			const props = page.locator('[data-slot="construction-props"]');
			const readProgress = () => groundFloor.evaluate(el => Number(el.style.getPropertyValue('--ground-progress')));
			await expect(groundFloor).toHaveAttribute('data-revealed', 'false');
			await section.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top));
			await expect(board).toHaveCSS('opacity', '1');
			await expect.poll(() => board.evaluate(el => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
			const dividerGeometry = await measureCloserGap(page);
			await testInfo.attach('divider-geometry', { body: JSON.stringify(dividerGeometry), contentType: 'application/json' });
			if (process.env.S8_EVIDENCE) {
				await mkdir(process.env.S8_EVIDENCE, { recursive: true });
				await writeFile(join(process.env.S8_EVIDENCE, `${locale}-${viewport.width}x${viewport.height}-dividers.json`), JSON.stringify(dividerGeometry, null, 2));
			}
			expect.soft(dividerGeometry.ctaGap, 'reference CTA heading begins 4rem after its hand-drawn divider').toBeCloseTo(64, 1);
			expect.soft(dividerGeometry.terminusGap, 'Terminus uses the measured CTA gap, including the divider edge').toBeCloseTo(dividerGeometry.ctaGap, 1);
			expect.soft(dividerGeometry.terminusGap, 'both gaps stay pinned to the intended value').toBeCloseTo(64, 1);
			if (viewport.width < 1024) {
				expect.soft(dividerGeometry.sharedHeadingGap, 'board follows the kit rail title spacing').toBeCloseTo(dividerGeometry.railTitleGap, 1);
			}
			const geometry = await section.evaluate(el => {
				const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
				const content = el.parentElement!;
				const heading = el.closest('[data-slot="page-section"]')!.querySelector('[data-slot="rail-title"]')!;
				const stacked = getComputedStyle(heading.querySelector('h2')!).writingMode === 'horizontal-tb';
				return {
					gap: box('[data-closer-board]').top - content.getBoundingClientRect().top,
					wrapperGap: el.getBoundingClientRect().top - content.getBoundingClientRect().top,
					headingGap: stacked ? box('[data-closer-board]').top - heading.getBoundingClientRect().bottom - parseFloat(getComputedStyle(heading.parentElement!).marginBottom) : null,
					sectionHeight: el.getBoundingClientRect().height,
				};
			});
			await testInfo.attach('geometry', { body: JSON.stringify(geometry), contentType: 'application/json' });
			expect.soft(Math.abs(geometry.gap - (viewport.width >= 1024 ? 64 : 0)), 'content adds only the intended inset').toBeLessThanOrEqual(1);
			expect.soft(Math.abs(geometry.wrapperGap), 'wrapper adds no top space').toBeLessThanOrEqual(1);
			if (geometry.headingGap !== null) expect.soft(Math.abs(geometry.headingGap), 'no extra inset after the shared heading wrapper').toBeLessThanOrEqual(1);
			if (process.env.S7_EVIDENCE) {
				await mkdir(process.env.S7_EVIDENCE, { recursive: true });
				await writeFile(join(process.env.S7_EVIDENCE, `${locale}-${viewport.width}x${viewport.height}-gap.json`), JSON.stringify(geometry, null, 2));
				if ([390, 820, 1440].includes(viewport.width) && viewport.height !== 1200) {
					await section.evaluate(el => window.scrollBy(0, el.parentElement!.parentElement!.getBoundingClientRect().top));
					await page.screenshot({ path: join(process.env.S7_EVIDENCE, `${locale}-${viewport.width}x${viewport.height}-terminus-top.png`) });
				}
			}

			await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
			await expect.poll(readProgress).toBe(1);
			await expect(groundFloor).not.toHaveAttribute('data-revealed', 'false');
			await expect.poll(() => props.locator('[data-construction-prop] > svg').evaluateAll(elements => Math.max(...elements.map(el => Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42))))).toBeLessThan(0.1);
			await expect.poll(() => page.locator('[data-slot="construction-ground"]').evaluate(el => Math.abs(el.getBoundingClientRect().height - (innerWidth < 768 ? 100 : 240)))).toBeLessThan(0.1);
			await expect.poll(() => page.locator('.closer-note path').evaluateAll(paths => paths.every(path => getComputedStyle(path).strokeDashoffset === '0px'))).toBe(true);
			const scene = await section.evaluate(el => {
				const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON();
				return { board: rect('[data-closer-board]'), cta: rect('[data-testid="closer-cta"]'), note: rect('.closer-note'), lamp: rect('[data-slot="closer-floodlight"] svg'),
					props: [...el.querySelectorAll('[data-construction-prop] > svg')].map(svg => svg.getBoundingClientRect().toJSON()), bottom: el.getBoundingClientRect().bottom };
			});
			const overlaps = (a: typeof scene.board, b: typeof scene.board) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
			for (const art of [scene.note, scene.lamp, ...scene.props]) {
				expect(overlaps(art, scene.board) || overlaps(art, scene.cta), 'ending clears board and CTA').toBe(false);
				expect(art.left).toBeGreaterThanOrEqual(-1);
				expect(art.right).toBeLessThanOrEqual(viewport.width + 1);
				expect(art.bottom).toBeLessThanOrEqual(scene.bottom + 1);
			}
			const floor = [scene.lamp, ...scene.props].sort((a, b) => a.left - b.left);
			floor.slice(1).forEach((art, i) => expect(art.left, 'around-fixture artwork stays distinct').toBeGreaterThanOrEqual(floor[i].right - 1));
			expect(Math.abs(scene.bottom - scene.lamp.bottom), 'no empty band below fixture').toBeLessThanOrEqual(1);
			const propsTop = Math.min(...scene.props.map(art => art.top));
			if (viewport.width >= 768) {
				expect(propsTop - scene.cta.bottom, 'top space is removed, not moved beneath the CTA').toBeLessThanOrEqual(80);
			} else {
				expect(propsTop - scene.note.bottom, 'no new empty band between the stacked note and floor').toBeLessThanOrEqual(16);
			}
			if (process.env.S7_EVIDENCE) {
				await page.screenshot({ path: join(process.env.S7_EVIDENCE, `${locale}-${viewport.width}x${viewport.height}-end.png`) });
				await writeFile(join(process.env.S7_EVIDENCE, `${locale}-${viewport.width}x${viewport.height}-scene.json`), JSON.stringify(scene, null, 2));
				if ([390, 820, 1440].includes(viewport.width) && viewport.height !== 1200) {
					await page.screenshot({ path: join(process.env.S7_EVIDENCE, `${locale}-${viewport.width}x${viewport.height}-full.png`), fullPage: true });
				}
			}

			// Reload with the ending halfway revealed, where scroll restoration must
			// preserve the anchor instead of resetting the scene to hidden or finished.
			await groundFloor.evaluate(el => {
				const vh = document.documentElement.clientHeight;
				const footerTopDoc = el.getBoundingClientRect().bottom + scrollY;
				const range = Math.min(vh * 0.25, Math.max(48, document.documentElement.scrollHeight - footerTopDoc - vh * 0.05));
				const targetBottom = vh * 0.95 - range * 0.5;
				window.scrollBy(0, el.getBoundingClientRect().bottom - targetBottom);
			});
			await expect.poll(readProgress).toBeCloseTo(0.5, 2);
			const beforeReload = await page.evaluate(() => scrollY);
			await page.reload();
			await expect.poll(() => page.evaluate(y => Math.abs(scrollY - y), beforeReload)).toBeLessThanOrEqual(2);
			await expect.poll(readProgress).toBeCloseTo(0.5, 2);
			await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
			await expect.poll(readProgress).toBe(1);
			await expect.poll(() => page.locator('.closer-note path').evaluateAll(paths => paths.every(path => getComputedStyle(path).strokeDashoffset === '0px'))).toBe(true);
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await expect.poll(readProgress).toBe(1);
			await expect(page.locator('.closer-note')).toHaveCSS('translate', 'none');
		});
	}
}

for (const width of [390, 820, 1440]) {
	test(`${width}px props and beam ease through scroll steps and reversals instead of jumping`, async ({ page }, testInfo) => {
		await page.setViewportSize({ width, height: 900 });
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.goto('/');
		const groundFloor = page.locator('[data-slot="construction-ground-floor"]');
		const props = page.locator('[data-slot="construction-props"]');
		await expect(groundFloor).toHaveAttribute('data-revealed', 'false');
		const move = (fraction: number) => groundFloor.evaluate((el, fraction) => {
			window.scrollBy(0, Math.ceil(el.getBoundingClientRect().bottom - innerHeight * fraction));
		}, fraction);
		const settled = () => expect.poll(() => props.locator('[data-construction-prop] > svg').evaluateAll(elements => {
			const progress = Number(document.querySelector<HTMLElement>('[data-slot="construction-ground-floor"]')!.style.getPropertyValue('--ground-progress'));
			return Math.max(...elements.map(el => Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 - (1 - progress) * el.getBoundingClientRect().height)));
		})).toBeLessThan(0.1);
		const flow = () => page.getByTestId('closer-section').evaluate(section => {
			const footer = document.querySelector('[data-testid="footer"]')!;
			return { sectionHeight: section.getBoundingClientRect().height, footerTop: footer.getBoundingClientRect().top + scrollY };
		});
		await page.evaluate(() => document.fonts.ready);
		await move(0.98);
		await settled();
		const reservedFlow = await flow();
		for (const [fraction, from, to] of [[0.7, 0, 1], [0.98, 1, 0], [0.7, 0, 1]]) {
			const samples = await groundFloor.evaluate(async (el, fraction) => {
				window.scrollBy(0, Math.ceil(el.getBoundingClientRect().bottom - innerHeight * fraction));
				// Deliver the actual new scroll position now, then flush Svelte's
				// microtask before creating and pausing transitions in this task.
				window.dispatchEvent(new Event('scroll'));
				await Promise.resolve();
				const artwork = [...document.querySelectorAll('[data-construction-prop] > svg')];
				artwork.forEach(svg => getComputedStyle(svg).transform);
				const transitions = artwork.flatMap(svg => svg.getAnimations().filter((animation): animation is CSSTransition =>
					animation instanceof CSSTransition && animation.transitionProperty === 'transform'));
				const beam = document.querySelector('.closer-beam')!;
				getComputedStyle(beam).scale;
				const beamTransitions = beam.getAnimations().filter((animation): animation is CSSTransition =>
					animation instanceof CSSTransition && animation.transitionProperty === 'scale');
				const allTransitions = [...transitions, ...beamTransitions];
				// Pause real browser transitions to sample interpolation independently of
				// runner frame rate. No transition means the old instantaneous jump.
				allTransitions.forEach(animation => animation.pause());
				const positions = [0, 0.25, 0.5, 0.75, 1].map(fraction => {
					allTransitions.forEach(animation => { animation.currentTime = Number(animation.effect!.getTiming().duration) * fraction; });
					return {
						props: artwork.map(svg => 1 - new DOMMatrixReadOnly(getComputedStyle(svg).transform).m42 / svg.getBoundingClientRect().height),
						beamScale: Number(getComputedStyle(beam).scale.split(' ').at(-1)),
						beamHeight: parseFloat(getComputedStyle(beam).height),
					};
				});
				allTransitions.forEach(animation => animation.finish());
				return { count: transitions.length, beamCount: beamTransitions.length, positions };
			}, fraction);
			expect(await flow(), 'the reveal holds the closing section and footer in place').toEqual(reservedFlow);
			expect(samples.count, 'all four props interpolate actual scroll changes').toBe(4);
			expect(samples.beamCount, 'beam scale interpolates actual scroll changes').toBe(1);
			for (let prop = 0; prop < 4; prop++) {
				const positions = samples.positions.map(sample => sample.props[prop]);
				expect(positions[0]).toBeCloseTo(from, 2);
				expect(positions.at(-1)).toBeCloseTo(to, 2);
				for (let i = 1; i < positions.length - 1; i++) {
					expect(positions[i]).toBeGreaterThan(0);
					expect(positions[i]).toBeLessThan(1);
					expect((positions[i] - positions[i - 1]) * (to - from)).toBeGreaterThan(0);
				}
			}
			expect(samples.positions[0].beamScale).toBeCloseTo(from, 2);
			expect(samples.positions.at(-1)!.beamScale).toBeCloseTo(to, 2);
			for (const sample of samples.positions.slice(1, -1)) {
				expect(sample.beamScale).toBeGreaterThan(0);
				expect(sample.beamScale).toBeLessThan(1);
				if (width >= 768) {
					expect(sample.beamHeight).toBeCloseTo(378, 1);
				}
			}
		}
		await move(0.94);
		await settled();
		const beforeWheel = await page.evaluate(() => scrollY);
		const [beamFrames] = await Promise.all([
			page.locator('.closer-beam').evaluate(async beam => {
				const frames = [], start = performance.now();
				while (performance.now() - start < 500) {
					await new Promise(requestAnimationFrame);
					const style = getComputedStyle(beam);
					frames.push({ ms: performance.now() - start, scale: style.scale, height: style.height,
						baseGap: beam.getBoundingClientRect().bottom - beam.parentElement!.querySelector('svg')!.getBoundingClientRect().top });
				}
				return frames;
			}),
			page.mouse.wheel(0, 120),
		]);
		await testInfo.attach('beam-wheel', { body: JSON.stringify(beamFrames), contentType: 'application/json' });
		for (const frame of beamFrames) expect(Math.abs(frame.baseGap), 'beam remains attached to the moving lamp').toBeLessThanOrEqual(1);
		await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(beforeWheel);
		await settled();
		await page.emulateMedia({ reducedMotion: 'reduce' });
		for (const svg of await props.locator('[data-construction-prop] > svg').all()) {
			await expect(svg).toHaveCSS('transform', 'none');
			await expect(svg).toHaveCSS('transition-duration', '0s');
		}
		await expect(page.locator('.closer-beam')).toHaveCSS('scale', 'none');
		await expect(page.locator('.closer-beam')).toHaveCSS('transition-duration', '0s');
	});
}

for (const viewport of [
	{ width: 390, height: 844 },
	{ width: 1024, height: 768 },
	{ width: 1440, height: 900 },
]) {
	test(`${viewport.width}x${viewport.height} closer stage clip edge stays flush with hazard stripe and opaque footer surface`, async ({ page }) => {
		await page.setViewportSize(viewport);
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.goto('/');
		const groundFloor = page.locator('[data-slot="construction-ground-floor"]');
		const props = page.locator('[data-slot="construction-props"]');
		const readProgress = () => groundFloor.evaluate(el => Number(el.style.getPropertyValue('--ground-progress')));
		await expect(groundFloor).toHaveAttribute('data-revealed', 'false');
		await page.evaluate(() => document.fonts.ready);

		const moveTo = async (fraction: number) => {
			await groundFloor.evaluate((el, targetFraction) => {
				window.scrollBy(0, Math.ceil(el.getBoundingClientRect().bottom - innerHeight * targetFraction));
			}, fraction);
		};
		const waitSettled = async () => {
			await expect.poll(() => props.locator('[data-construction-prop] > svg').evaluateAll(elements => {
				const progress = Number(document.querySelector<HTMLElement>('[data-slot="construction-ground-floor"]')!.style.getPropertyValue('--ground-progress'));
				return Math.max(...elements.map(el => Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 - (1 - progress) * el.getBoundingClientRect().height)));
			})).toBeLessThan(0.1);
		};
		const measureFloor = () => page.evaluate(() => {
			const stages = [...document.querySelectorAll('[data-slot="construction-ground-floor"], [data-slot="construction-ground-stage"]')].map(el => el.getBoundingClientRect().bottom);
			const propClips = [...document.querySelectorAll('[data-construction-prop]')].map(el => el.getBoundingClientRect().bottom);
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

		const assertFlush = (sample: Awaited<ReturnType<typeof measureFloor>>, label: string) => {
			expect(sample.stages.length, `${label}: both stages present`).toBeGreaterThanOrEqual(2);
			for (const stageBottom of sample.stages) {
				expect(Math.abs(sample.hazardStripeTop - stageBottom), `${label}: |hazardStripeTop - stageBottom| <= 0.5px`).toBeLessThanOrEqual(0.5);
			}
			for (const propBottom of sample.propClips) {
				expect(Math.abs(sample.hazardStripeTop - propBottom), `${label}: |hazardStripeTop - propClipBottom| <= 0.5px`).toBeLessThanOrEqual(0.5);
			}
			expect(Math.abs(sample.footerSurfaceTop - sample.hazardStripeBottom), `${label}: |footerSurfaceTop - hazardStripeBottom| <= 0.5px`).toBeLessThanOrEqual(0.5);
			expect(Math.abs(sample.footerTop - sample.hazardStripeTop), `${label}: footer top stays flush with hazard stripe`).toBeLessThanOrEqual(0.5);
			expect(sample.footerBackground, `${label}: footer surface stays opaque`).not.toMatch(/^(transparent|rgba\(0,\s*0,\s*0,\s*0\))$/);
		};

		let baselineScrollHeight: number | null = null;
		let baselineFooterDocumentTop: number | null = null;

		for (const [targetProgress, fraction] of [
			[0, 0.98],
			[0.25, 0.8875],
			[0.5, 0.825],
			[1, 0.66],
		] as const) {
			await moveTo(fraction);
			await expect.poll(readProgress).toBeCloseTo(targetProgress, 2);
			await waitSettled();
			const sample = await measureFloor();
			assertFlush(sample, `progress ${targetProgress}`);
			if (baselineScrollHeight === null) {
				baselineScrollHeight = sample.scrollHeight;
				baselineFooterDocumentTop = sample.footerDocumentTop;
			} else {
				expect(sample.scrollHeight, `progress ${targetProgress}: document scroll height stays fixed`).toBe(baselineScrollHeight);
				expect(Math.abs(sample.footerDocumentTop - baselineFooterDocumentTop!), `progress ${targetProgress}: footer does not travel`).toBeLessThanOrEqual(0.5);
			}
		}

		await page.emulateMedia({ reducedMotion: 'reduce' });
		for (const fraction of [0.98, 0.66]) {
			await moveTo(fraction);
			await expect.poll(readProgress).toBe(1);
			for (const svg of await props.locator('[data-construction-prop] > svg').all()) {
				await expect(svg).toHaveCSS('opacity', '1');
				await expect(svg).toHaveCSS('transform', 'none');
			}
			const sample = await measureFloor();
			assertFlush(sample, `reduced motion at ${fraction}`);
			expect(sample.scrollHeight, `reduced motion at ${fraction}: document scroll height stays fixed`).toBe(baselineScrollHeight);
			expect(Math.abs(sample.footerDocumentTop - baselineFooterDocumentTop!), `reduced motion at ${fraction}: footer does not travel`).toBeLessThanOrEqual(0.5);
		}
	});
}
