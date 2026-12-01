import { test, expect } from '@playwright/test';
import { expectDecorativeEdges } from './_support/accessibility';
import { blockExternalRequests, nextFrames } from './_support/helpers';

test.describe('Home manifesto edges, cold-load CLS, and scrub', () => {
	test('cold home load keeps zero Easter-egg layout shift at phone and desktop widths', async ({ browser, baseURL }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit cold-load viewports run once on desktop.');
		for (const width of [390, 1440]) {
			const context = await browser.newContext({
				baseURL,
				viewport: { width, height: 900 },
				colorScheme: 'dark',
				serviceWorkers: 'block',
			});
			await context.addInitScript(() => {
				type Shift = { startTime: number; value: number; edge: boolean };
				const state = {
					supported: PerformanceObserver.supportedEntryTypes.includes('layout-shift'),
					shifts: [] as Shift[],
				};
				Object.defineProperty(window, '__manifestoCLS', { value: state });
				document.addEventListener('themechange', () => performance.mark('cls-app-mounted'), { once: true });
				if (state.supported) {
					new PerformanceObserver((list) => {
						for (const item of list.getEntries()) {
							const entry = item as PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: { node?: Node }[] };
							if (entry.hadRecentInput) continue;
							const elements = (entry.sources ?? [])
								.map((s) => (s.node instanceof Element ? s.node : s.node?.parentElement))
								.filter((el): el is Element => Boolean(el));
							state.shifts.push({
								startTime: entry.startTime,
								value: entry.value,
								edge: elements.some((el) => Boolean(el.closest('[data-testid="manifesto-edge-right"]'))),
							});
						}
					}).observe({ type: 'layout-shift', buffered: true });
				}
			});
			const page = await context.newPage();
			try {
				await blockExternalRequests(page);
				await page.goto('/');
				await expect.poll(() => page.evaluate(() => performance.getEntriesByName('cls-app-mounted').length)).toBe(1);
				await page.evaluate(() => document.fonts.ready);
				await expect(page.getByTestId('manifesto-edge-right')).toBeAttached();
				await nextFrames(page, 6);
				const state = await page.evaluate(
					() => (window as unknown as { __manifestoCLS: { supported: boolean; shifts: { value: number; edge: boolean }[] } }).__manifestoCLS,
				);
				expect(state.supported).toBe(true);
				const edgeCLS = state.shifts.filter((s) => s.edge).reduce((sum, s) => sum + s.value, 0);
				expect(edgeCLS, `${width}px Easter-egg CLS`).toBe(0);
			} finally {
				await context.close();
			}
		}
	});

	for (const locale of ['', 'fr', 'es'] as const) {
		test(`${locale || 'en'}: decorative edges stay noninteractive, clear of content, and mutation-free on scroll`, async ({ page }, testInfo) => {
			test.skip(testInfo.project.name !== 'desktop', 'Explicit edge geometry matrix runs once on desktop.');
			await blockExternalRequests(page);
			await page.setViewportSize({ width: 1440, height: 900 });
			await page.goto('/' + locale);
			await page.evaluate(() => document.fonts.ready);
			const edge = page.getByTestId('manifesto-edge-right');
			await expect(edge).toBeVisible();
			await expect(edge).toHaveCSS('opacity', '0.45');
			await expect(page.locator('[data-decorative-edge]')).not.toHaveCount(0);
			await expectDecorativeEdges(page);

			const sizes: [number, number][] = [
				[320, 640],
				[360, 840],
				[360, 841],
				[390, 880],
				[768, 900],
				[1024, 900],
				[1440, 900],
			];
			for (const [width, height] of sizes) {
				await page.setViewportSize({ width, height });
				await page.getByTestId('manifesto-section').scrollIntoViewIfNeeded();
				const form = await edge.evaluate((node) => {
					const route = node.querySelector<HTMLElement>('.manifesto__route')!;
					const fields = [...node.querySelectorAll<HTMLElement>('.manifesto__full .manifesto__coord')];
					const section = node.closest('[data-testid="manifesto-section"]')!;
					const visible = (el: HTMLElement) => {
						const r = el.getBoundingClientRect();
						return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility === 'visible';
					};
					const style = getComputedStyle(route);
					const box = route.getBoundingClientRect();
					const bounds = section.getBoundingClientRect();
					const range = document.createRange();
					range.selectNodeContents(route);
					const ink = range.getBoundingClientRect();
					return {
						routeVisible: visible(route),
						fullVisible: fields.map(visible),
						expected: fields.slice(2).map((el) => (el.textContent ?? '').replace(/^\S+\s+/, '').split(',')[0]!.trim()).join(' · '),
						actual: route.textContent,
						height: box.height,
						lineHeight: Number.parseFloat(style.lineHeight),
						fontSize: style.fontSize,
						left: Math.min(box.left, ink.left),
						right: Math.max(box.right, ink.right),
						sectionLeft: bounds.left,
						sectionRight: bounds.right,
						pillHeights: [...section.querySelectorAll('[data-testid="manifesto-pill"]')].map((el) => el.getBoundingClientRect().height),
					};
				});
				expect(form.pillHeights.length).toBeGreaterThan(0);
				for (const pillHeight of form.pillHeights) expect(pillHeight).toBeGreaterThanOrEqual(44);
				const shortRoute = width <= 360 && height <= 840;
				expect(form.routeVisible).toBe(shortRoute);
				expect(form.fullVisible).toEqual(Array(6).fill(!shortRoute));
				if (shortRoute) {
					expect(form.actual).toBe(form.expected);
					expect(form.fontSize).toBe('9px');
					expect(form.height).toBeCloseTo(form.lineHeight, 1);
					expect(form.left).toBeGreaterThanOrEqual(form.sectionLeft);
					expect(form.right).toBeLessThanOrEqual(form.sectionRight);
				}

				await expect
					.poll(
						async () =>
							edge.evaluate(
								(node, dims) => {
									const box = node.getBoundingClientRect();
									const shortPhone = dims.width <= 360 && dims.height <= 840;
									const tightPhoneArt = dims.width <= 640 && !shortPhone && !(dims.width >= 360 && dims.height >= 880);
									const clearance = (other: DOMRect) =>
										Math.hypot(
											Math.max(other.left - box.right, box.left - other.right, 0),
											Math.max(other.top - box.bottom, box.top - other.bottom, 0),
										);
									const obstacles = [
										...document.querySelectorAll(
											'[data-testid="manifesto-prompt"], .manifesto__statement, [data-testid="manifesto-line-huge"], [data-testid="manifesto-pill"], [data-testid="manifesto-edge-bottom"], [data-testid="manifesto-edge-left"] .manifesto__readout, [data-testid="manifesto-edge-top"], .manifesto__stripe, .manifesto__badge, .manifesto__roundel, .manifesto__roundel-name, .manifesto__beck-line, .manifesto__chevrons',
										),
									];
									const section = node.closest('[data-testid="manifesto-section"]')!.getBoundingClientRect();
									const violations = obstacles.flatMap((el) => {
										const other = el.getBoundingClientRect();
										if (!other.width || !other.height) return [];
										const minimum = el.matches('[data-testid="manifesto-prompt"]')
											? 24
											: el.matches('.manifesto__statement, [data-testid="manifesto-line-huge"], [data-testid="manifesto-pill"]')
												? shortPhone ? 8 : 24
												: el.matches('.manifesto__badge')
													? 16
													: el.matches('.manifesto__stripe, .manifesto__roundel, .manifesto__roundel-name')
														? tightPhoneArt ? 0 : 16
														: 0;
										const distance = clearance(other);
										const intersects = box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top;
										return intersects || distance < minimum ? [{ element: el.getAttribute('data-testid') ?? el.className, minimum, distance }] : [];
									});
									if (
										getComputedStyle(node).visibility !== 'visible' ||
										box.width <= 0 ||
										box.left < section.left ||
										box.right > section.right ||
										box.top < section.top ||
										box.bottom > section.bottom
									) {
										violations.push({ element: 'section bounds', minimum: 0, distance: -1 });
									}
									return violations;
								},
								{ width, height },
							),
						{ message: `${locale || 'en'} ${width}x${height} clearance` },
					)
					.toEqual([]);
			}

			// Verify zero DOM attribute mutations and stable position during scroll.
			const scrollProof = await edge.evaluate(async (node) => {
				const section = node.closest('[data-testid="manifesto-section"]')!;
				const origin = section.getBoundingClientRect().top + scrollY;
				let mutations = 0;
				const observer = new MutationObserver((records) => { mutations += records.length; });
				observer.observe(node, { attributes: true });
				const positions = [];
				for (const offset of [0, 150, 300]) {
					scrollTo(0, origin + offset);
					await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
					const box = node.getBoundingClientRect();
					const base = section.getBoundingClientRect();
					positions.push({ scroll: scrollY, x: box.left - base.left, y: box.top - base.top });
				}
				observer.disconnect();
				return { mutations, positions };
			});
			expect(scrollProof.mutations).toBe(0);
			expect(new Set(scrollProof.positions.map((p) => p.scroll)).size).toBe(3);
			for (const position of scrollProof.positions) {
				expect(position.x).toBeCloseTo(scrollProof.positions[0]!.x, 1);
				expect(position.y).toBeCloseTo(scrollProof.positions[0]!.y, 1);
			}
		});
	}

	test('manifesto scrub follows scroll down, up, mid-page reload, and holds scale 1 under reduced motion @motion', async ({ page }) => {
		await blockExternalRequests(page);
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.goto('/');
		const statement = page.getByTestId('manifesto-text');
		const scaleAt = async (progress: number) => {
			await page.getByTestId('manifesto-section').evaluate((section, p) => {
				const box = section.getBoundingClientRect();
				window.scrollTo({ top: scrollY + box.top - innerHeight + p * (box.height + innerHeight), behavior: 'instant' });
			}, progress);
			const expected = 0.85 + Math.sin(progress * Math.PI) * 0.15;
			await expect.poll(() => statement.evaluate((node) => Number(getComputedStyle(node).scale))).toBeCloseTo(expected, 2);
		};
		for (const progress of [0.1, 0.5, 0.9, 0.5, 0.1, 0.5]) await scaleAt(progress);
		const scrollBeforeReload = await page.evaluate(() => scrollY);
		expect(scrollBeforeReload).toBeGreaterThan(0);
		await page.reload();
		await expect.poll(() => page.evaluate((before) => Math.abs(scrollY - before), scrollBeforeReload)).toBeLessThanOrEqual(2);
		await expect
			.poll(() =>
				statement.evaluate((node) => {
					const section = node.closest('section')!;
					const box = section.getBoundingClientRect();
					const progress = Math.min(1, Math.max(0, (innerHeight - box.top) / (box.height + innerHeight)));
					return Math.abs(Number(getComputedStyle(node).scale) - (0.85 + Math.sin(progress * Math.PI) * 0.15));
				}),
			)
			.toBeLessThan(0.01);

		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await page.getByTestId('manifesto-section').scrollIntoViewIfNeeded();
		await expect(page.getByTestId('manifesto-text')).toHaveCSS('scale', '1');
	});
});
