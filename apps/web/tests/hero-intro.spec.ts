import { test, expect, type Page } from '@playwright/test';
import { siteLabels } from '../src/lib/content/site-labels';
import { blockExternalRequests, nextFrames } from './_support/helpers';

type InkFrame = { visible: boolean; ink: number; letteringInk: number; arrowInk: number };

async function expectIdleHero(page: Page) {
	await expect(page.getByTestId('hero-banner')).toHaveClass(/hero-intro-done/);
	await expect(page.locator('.hero-metro-wrapper')).toBeHidden();
	await expect(page.getByTestId('hero-line1')).toBeVisible();
	await expect(page.locator('.hero-pin').locator('..')).not.toHaveClass(/pin-spacer/);
	await expect(page.locator('html')).not.toHaveAttribute('data-hero-intro-done');
}

async function expectNotOrangeWall(page: Page, moment: string): Promise<void> {
	const geometry = await page.getByTestId('hero-text-container').evaluate((el) => {
		let opacity = 1;
		for (let node: Element | null = el; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
		return { opacity, width: el.getBoundingClientRect().width, viewport: innerWidth };
	});
	expect(geometry.opacity === 0 || geometry.width <= geometry.viewport + 1, `${moment}: visible hero text stays within viewport`).toBe(true);
}

async function scrollIntroThrough(page: Page): Promise<void> {
	for (let step = 0; step < 40; step++) {
		const spacerGone = await page.evaluate(() => {
			if (document.querySelector('.pin-spacer') === null) return true;
			const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
			if (!atBottom) window.scrollBy(0, window.innerHeight * 0.9);
			return false;
		});
		if (spacerGone) return;
		await nextFrames(page, 2);
	}
}

async function settledHeroScale(page: Page): Promise<number> {
	const text = page.getByTestId('hero-text-container');
	await expect.poll(() => text.evaluate((element) => getComputedStyle(element).opacity)).toBe('1');
	return text.evaluate(async (element) => {
		const deadline = performance.now() + 10_000;
		let anchor = Number.NaN;
		let stableSince = performance.now();
		while (performance.now() < deadline) {
			await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
			const scale = new DOMMatrixReadOnly(getComputedStyle(element).transform).a;
			if (!Number.isFinite(anchor) || Math.abs(scale - anchor) > 0.001) {
				anchor = scale;
				stableSince = performance.now();
			} else if (performance.now() - stableSince >= 120) {
				return scale;
			}
		}
		throw new Error('Hero zoom did not settle before the near-end check');
	});
}

test.describe('Hero intro idle, reload, and history safety', () => {
	test.skip(({ viewport }) => viewport!.width < 1024, 'Desktop intro lifecycle checks.');

	test('server-rendered hero is collapsed before JS and storage states never auto-start the metro', async ({ browser, baseURL, page }) => {
		test.setTimeout(60_000);
		const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
		const noJsPage = await context.newPage();
		try {
			await noJsPage.goto('/');
			await expectIdleHero(noJsPage);
		} finally {
			await context.close();
		}

		await page.clock.setFixedTime(new Date('2026-06-15T12:00:00'));
		for (const storage of ['fresh', 'today', 'yesterday', 'corrupt', 'denied'] as const) {
			const ctx = await browser.newContext({ baseURL });
			const p = await ctx.newPage();
			try {
				await p.addInitScript((state) => {
					if (state === 'denied') {
						Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } });
						return;
					}
					const now = new Date();
					if (state === 'yesterday') now.setDate(now.getDate() - 1);
					const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
					if (state === 'fresh') localStorage.removeItem('yesid:hero-intro-day');
					else localStorage.setItem('yesid:hero-intro-day', state === 'corrupt' ? 'invalid' : day);
				}, storage);
				await p.goto('/');
				await expectIdleHero(p);
				await p.reload();
				await expectIdleHero(p);
				await expect(p.getByTestId('hero-dot-replay')).toBeEnabled();
			} finally {
				await ctx.close();
			}
		}
	});

	test('reload during replay, Back/Forward, and interrupted view transitions return cleanly to idle hero', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Navigation race runs once on desktop.');
		await page.goto('/');
		await page.getByTestId('hero-dot-replay').click();
		await expect(page.locator('.hero-pin').locator('..')).toHaveClass(/pin-spacer/);
		await page.reload();
		await expectIdleHero(page);

		// Back/Forward history round-trip.
		await page.getByTestId('hero-transit-card').getByTestId('home-project-case-study').click();
		await expect(page.getByTestId('project-detail-page')).toBeVisible();
		await page.goBack();
		await expectIdleHero(page);
		await page.goForward();
		await expect(page.getByTestId('project-detail-page')).toBeVisible();
		await page.goBack();
		await expectIdleHero(page);

		// Held view-transition race.
		await page.addInitScript(() => {
			if (sessionStorage.getItem('test:held-transition')) return;
			const start = document.startViewTransition.bind(document);
			document.startViewTransition = (update) => {
				sessionStorage.setItem('test:held-transition', 'true');
				document.startViewTransition = start;
				return start(async () => {
					document.documentElement.dataset.transitionHeld = 'true';
					await new Promise<void>((resolve) => window.addEventListener('test:release-transition', () => resolve(), { once: true }));
					const finished = typeof update === 'function' ? update() : undefined;
					delete document.documentElement.dataset.transitionHeld;
					await finished;
				});
			};
		});
		await page.goto('/');
		await page.getByTestId('hero-dot-replay').waitFor({ state: 'visible' });
		await page.getByTestId('hero-transit-card').getByTestId('home-project-case-study').click();
		await page.waitForFunction(() => document.documentElement.dataset.transitionHeld === 'true');
		await expect(page).toHaveURL(/\/projects\/transit-data-pipeline$/);
		await page.goBack();
		await expect(page).toHaveURL(/\/$/);
		await expectIdleHero(page);
		await page.evaluate(() => window.dispatchEvent(new Event('test:release-transition')));
		await page.waitForFunction(() => document.documentElement.dataset.transitionHeld !== 'true');
		await expectIdleHero(page);
		await expect(page.getByTestId('project-detail-page')).toHaveCount(0);
	});
});

test.describe('Hero replay, scrub, rewind, and reduced motion', () => {
	test('dot activation plays metro without caption ink overlap and collapses cleanly on scroll-through', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Full metro replay scrub runs once on desktop.');
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.addInitScript(() => {
			const events: string[] = [];
			Reflect.set(window, 'heroInkEvents', events);
			document.addEventListener('animationstart', (event) => {
				const id = (event.target as Element).getAttribute('data-testid');
				if (id?.startsWith('hero-annotation-') && (event.target as Element).closest('[data-testid="hero-banner"]')) events.push(id);
			});
		});
		await page.goto('/');
		await expect(page.getByTestId('hero-banner').getByTestId('hero-dot-annotation')).toBeVisible();
		await expect.poll(() => page.evaluate(() => (Reflect.get(window, 'heroInkEvents') as string[]).at(-1))).toBe('hero-annotation-tip');
		const inkEvents = await page.evaluate(() => Reflect.get(window, 'heroInkEvents') as string[]);
		expect(inkEvents.at(-2)).toBe('hero-annotation-arrow');
		expect(inkEvents.at(-1)).toBe('hero-annotation-tip');
		expect(inkEvents.slice(0, -2).every((id) => id === 'hero-annotation-letter')).toBe(true);

		const dot = page.getByTestId('hero-dot-replay');
		const collapsedHeight = await page.evaluate(() => document.documentElement.scrollHeight);
		const viewportHeight = page.viewportSize()!.height;

		// Keyboard focus + Enter rewinds without painting an orange wall.
		for (let step = 0; step < 16; step++) {
			if (await dot.evaluate((el) => el === document.activeElement)) break;
			await page.keyboard.press('Tab');
		}
		await expect(dot).toBeFocused();
		await page.keyboard.press('Enter');

		await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight), { timeout: 15_000 }).toBeGreaterThan(collapsedHeight + viewportHeight * 2);
		await expect.poll(() => page.locator('.pin-spacer').count(), { timeout: 15_000 }).toBeGreaterThan(0);
		await expect(page.getByTestId('metro-network-container')).toBeVisible();

		// Caption must not overlap drawn metro SVG paths.
		await expect(page.getByTestId('metro-legend')).toHaveCount(0);
		const caption = page.getByTestId('metro-caption');
		await expect(caption).toContainText(siteLabels.ui.metroCaption.en);
		const inkHits = await page.evaluate(() => {
			const svg = document.querySelector('[data-testid="metro-network-container"] svg');
			const cap = document.querySelector('[data-testid="metro-caption"]');
			if (!svg || !cap) return null;
			const c = cap.getBoundingClientRect();
			const hits: string[] = [];
			for (const el of Array.from(svg.querySelectorAll('path')) as SVGGeometryElement[]) {
				const r = el.getBoundingClientRect();
				if ((!r.width && !r.height) || !(r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top)) continue;
				const ctm = el.getScreenCTM();
				if (!ctm) continue;
				const inv = ctm.inverse();
				let hit = false;
				for (let gx = 0; gx <= 12 && !hit; gx++) {
					for (let gy = 0; gy <= 4 && !hit; gy++) {
						const pt = new DOMPoint(c.left + (c.width * gx) / 12, c.top + (c.height * gy) / 4).matrixTransform(inv);
						try {
							if (el.getAttribute('stroke') && el.isPointInStroke(pt as DOMPointInit)) hit = true;
							const fill = el.getAttribute('fill');
							if (fill && fill !== 'none' && el.isPointInFill(pt as DOMPointInit)) hit = true;
						} catch {
							hit = true;
						}
					}
				}
				if (hit) hits.push(el.getAttribute('class') || 'unclassed');
			}
			return hits;
		});
		expect(inkHits).toEqual([]);

		const pinDistance = await page.locator('.pin-spacer').evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
		await page.waitForFunction((band) => window.scrollY < band, pinDistance * 0.4, { polling: 'raf', timeout: 15_000 });
		await expectNotOrangeWall(page, 'mid-rewind');
		await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 }).toBeLessThan(8);
		await expectNotOrangeWall(page, 'settled at top');
		expect(await page.getByTestId('hero-text-container').evaluate((el) => getComputedStyle(el).opacity)).toBe('0');

		// Near-end scroll scrub still differs from final pose before pin release.
		await page.evaluate(() => {
			const spacer = document.querySelector('.hero-pin')!.parentElement!;
			window.scrollTo({ top: parseFloat(getComputedStyle(spacer).paddingBottom) * 0.98, behavior: 'instant' });
		});
		expect(await settledHeroScale(page)).toBeGreaterThan(1.01);
		await expect(page.getByTestId('hero-banner').getByTestId('hero-dot-annotation')).toBeHidden();

		// Scroll through collapses track and replays progressive annotation ink.
		await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
		await page.evaluate(() => {
			const frames: InkFrame[] = [];
			Reflect.set(window, 'heroInkFrames', frames);
			Reflect.set(window, 'captureHeroInk', true);
			const watch = () => {
				const svg = document.querySelector<SVGSVGElement>('[data-testid="hero-dot-annotation"]')!;
				const lettering = svg.querySelector('[data-testid="hero-annotation-label"]')!;
				let length = 0, drawn = 0, lLen = 0, lDrawn = 0, aLen = 0, aDrawn = 0;
				for (const path of svg.querySelectorAll<SVGPathElement>('path')) {
					const size = path.getTotalLength();
					if (!size) continue;
					const norm = Number(path.getAttribute('pathLength')) || size;
					const ink = size * (1 - Math.max(0, Math.min(1, parseFloat(getComputedStyle(path).strokeDashoffset) / norm)));
					length += size; drawn += ink;
					if (lettering.contains(path)) { lLen += size; lDrawn += ink; }
					else { aLen += size; aDrawn += ink; }
				}
				frames.push({
					visible: svg.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
					ink: length ? drawn / length : 0,
					letteringInk: lLen ? lDrawn / lLen : 0,
					arrowInk: aLen ? aDrawn / aLen : 0,
				});
				if (Reflect.get(window, 'captureHeroInk')) requestAnimationFrame(watch);
			};
			requestAnimationFrame(watch);
		});

		await scrollIntroThrough(page);
		await expect.poll(() => page.locator('.pin-spacer').count(), { timeout: 15_000 }).toBe(0);
		expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(collapsedHeight + viewportHeight);
		await expect(page.getByTestId('metro-network-container')).toBeHidden();
		await expect(page.getByTestId('hero-banner').getByTestId('hero-dot-annotation')).toBeVisible();

		const frames = () => page.evaluate(() => Reflect.get(window, 'heroInkFrames') as InkFrame[]);
		await expect.poll(async () => (await frames()).filter((f) => f.visible).at(-1)?.ink).toBeGreaterThanOrEqual(0.999);
		await page.evaluate(() => Reflect.set(window, 'captureHeroInk', false));
		const visibleFrames = (await frames()).filter((f) => f.visible);
		expect(visibleFrames[0]!.ink).toBeLessThan(0.999);

		// Spacebar triggers a repeatable replay cleanly.
		await dot.focus();
		await page.keyboard.press('Space');
		await expect.poll(() => page.locator('.pin-spacer').count(), { timeout: 15_000 }).toBe(1);
		await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 }).toBeLessThan(8);
		await scrollIntroThrough(page);
		await expect(dot).toBeFocused();
	});

	test('replay zoom advances smoothly across mid-rewind resize at phone and desktop widths', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit clock/viewport rewind matrix runs once on desktop.');
		await blockExternalRequests(page);
		for (const width of [390, 1440]) {
			await page.setViewportSize({ width, height: 900 });
			await page.emulateMedia({ reducedMotion: 'no-preference' });
			await page.goto('/');
			const dot = page.getByTestId('hero-dot-replay');
			await expect(dot).toBeEnabled();
			await expect(dot).toHaveAccessibleName(siteLabels.a11y.replayIntro.en);
			await expect.poll(() => page.getByTestId('hero-annotation-tip').evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset))).toBe(0);
			await page.clock.install();
			await page.clock.pauseAt(new Date(Date.now() + 100));
			await dot.click();
			await expect(page.locator('.pin-spacer')).toHaveCount(1);
			const scales: number[] = [];
			for (let time = 0; time < 3600; time += 50) {
				if (time === 500) await page.setViewportSize({ width: width + 1, height: 900 });
				if (time === 600) await page.setViewportSize({ width, height: 900 });
				await page.clock.runFor(50);
				if (time === 50) {
					const glyph = (await page.getByTestId('hero-dot').boundingBox())!;
					expect((glyph.width * glyph.height) / (width * 900)).toBeLessThan(0.2);
				}
				scales.push(await page.getByTestId('hero-text-container').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a));
			}
			const maximum = Math.max(...scales);
			expect(maximum).toBeGreaterThan(20);
			expect(Math.max(...scales.slice(1).map((scale, i) => Math.abs(scale - scales[i]!) / maximum))).toBeLessThan(0.1);
			expect(scales[1]! / maximum).toBeLessThan(0.15);
			await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(8);
			await expect(page.getByTestId('hero-text-container')).toHaveCSS('opacity', '0');
			await page.clock.resume();
			await page.evaluate(() => window.scrollTo({ top: innerHeight, behavior: 'instant' }));
			await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
			await expect(page.locator('.pin-spacer')).toHaveCount(1);
		}
	});

	test('reduced motion keeps annotation static and toggles still metro scene @motion', async ({ page }) => {
		await page.goto('/');
		const dot = page.getByTestId('hero-dot-replay');
		await expect(dot).toBeEnabled();
		const annotation = page.getByTestId('hero-banner').getByTestId('hero-dot-annotation');
		await expect(annotation).toBeVisible();
		expect(await annotation.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)).toBe(0);
		await dot.focus();
		await page.keyboard.press('Enter');
		const scene = page.getByRole('region', { name: 'Montréal metro scene' });
		await expect(scene).toBeFocused();
		await expect(page.locator('.pin-spacer')).toHaveCount(0);
		await dot.focus();
		await page.keyboard.press('Space');
		await expect(scene).toHaveCount(0);
		await expect(dot).toBeFocused();
		await expect(page.getByTestId('metro-network-container')).toBeHidden();
	});
});
