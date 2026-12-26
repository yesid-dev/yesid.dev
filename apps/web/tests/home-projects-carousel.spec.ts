import { expect, test, type Locator } from '@playwright/test';
import { AVAILABLE_LOCALES as PUBLISHED_LOCALES } from '../src/lib/utils/locale';
import { blockExternalRequests } from './_support/helpers';
import { installNavigationContentFixture, navigateWithContentFixture } from './_support/navigation-content-fixture';

const LISTING_CARD_ROWS = ['title', 'excerpt', 'service', 'services', 'links'] as const;
const HOME_CARD_ROWS = ['image', 'title', 'excerpt', 'facts', 'links'] as const;
type CardRow = (typeof LISTING_CARD_ROWS)[number] | (typeof HOME_CARD_ROWS)[number];

async function hasMultipleCardColumns(cards: Locator) {
	return cards.first().evaluate((card) => {
		const frame = card.closest('[data-testid="proof-reel-section"]')?.querySelector('[data-testid="proof-track"]') ?? card.parentElement!;
		return frame.getBoundingClientRect().width >= card.getBoundingClientRect().width * 2 - 1;
	});
}

async function expectCardRowsNatural(cards: Locator, rowNames: readonly CardRow[] = LISTING_CARD_ROWS) {
	for (const row of rowNames) {
		const rows = row === 'title' ? cards.getByRole('heading') : cards.getByTestId(new RegExp(`(?:project-card|proof-card|proof)-${row}$`));
		await expect.poll(() => rows.evaluateAll((nodes) => {
			const visible = nodes.filter((node) => node.checkVisibility());
			if (!visible.length) return Infinity;
			return Math.max(...visible.map((node) => {
				const element = node as HTMLElement;
				const height = element.getBoundingClientRect().height;
				const minimum = element.style.minHeight;
				element.style.minHeight = '0px';
				const natural = element.getBoundingClientRect().height;
				element.style.minHeight = minimum;
				return Math.abs(height - natural);
			}));
		}), { message: `${row} rows keep their natural heights in one column` }).toBeLessThanOrEqual(1);
	}
}

async function expectCardRowsAligned(cards: Locator, rowNames: readonly CardRow[] = LISTING_CARD_ROWS) {
	expect(await cards.count(), 'alignment needs multiple cards with different content').toBeGreaterThan(1);
	for (const row of rowNames) {
		const rows = row === 'title' ? cards.getByRole('heading') : cards.getByTestId(new RegExp(`(?:project-card|proof-card|proof)-${row}$`));
		await expect.poll(async () => {
			const heights = await rows.evaluateAll((nodes) => nodes
				.filter((node) => node.checkVisibility())
				.map((node) => node.getBoundingClientRect().height));
			return heights.length > 1 ? Math.max(...heights) - Math.min(...heights) : Infinity;
		}, { message: `${row} rows share a height across every card` }).toBeLessThanOrEqual(1);
	}
}

async function expectCardRowsForLayout(cards: Locator, rowNames: readonly CardRow[] = LISTING_CARD_ROWS) {
	if (await hasMultipleCardColumns(cards)) await expectCardRowsAligned(cards, rowNames);
	else await expectCardRowsNatural(cards, rowNames);
}

async function expectCardContentInside(card: Locator) {
	const violations = await card.evaluate((link) => {
		const failures: string[] = [];
		const cardBox = link.getBoundingClientRect();
		const selectors = ['[data-testid="proof-card-title"]', '[data-testid="proof-excerpt"]', '[data-testid="proof-card-links"] li'];
		for (const element of link.querySelectorAll<HTMLElement>(selectors.join(','))) {
			if (!element.checkVisibility()) continue;
			const name = element.dataset.testid ?? element.className;
			const range = document.createRange();
			range.selectNodeContents(element);
			const content = element.textContent?.trim() ? Array.from(range.getClientRects()) : [element.getBoundingClientRect()];
			for (const box of content) {
				if (!box.width || !box.height) failures.push(name + ': empty rendered content');
				if (box.left < cardBox.left - 1 || box.right > cardBox.right + 1 || box.top < cardBox.top - 1 || box.bottom > cardBox.bottom + 1) {
					failures.push(name + ': outside card');
				}
				let ancestor: HTMLElement | null = element;
				while (ancestor && ancestor !== link) {
					const style = getComputedStyle(ancestor);
					const bounds = ancestor.getBoundingClientRect();
					if (/hidden|clip|auto|scroll/.test(style.overflowX) && (box.left < bounds.left - 1 || box.right > bounds.right + 1)) {
						failures.push(name + ': horizontally clipped by ' + ancestor.className);
					}
					if (/hidden|clip|auto|scroll/.test(style.overflowY) && (box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1)) {
						failures.push(name + ': vertically clipped by ' + ancestor.className);
					}
					ancestor = ancestor.parentElement;
				}
			}
		}
		return failures;
	});
	expect(violations, 'card text must remain inside its clipping ancestors').toEqual([]);
}

async function cardPositions(reel: Locator) {
	return reel.evaluate((section) => {
		const frame = section.querySelector('[data-testid="proof-track"]')!.getBoundingClientRect();
		return [...section.querySelectorAll<HTMLElement>('[data-testid="proof-card"]')].map((card, index) => {
			const box = card.getBoundingClientRect();
			const visible = Math.max(0, Math.min(frame.right, box.right) - Math.max(frame.left, box.left));
			return { index, left: box.left, width: box.width, visible, complete: visible >= box.width - 1 };
		});
	});
}

async function expectWholeCards(reel: Locator) {
	let lastPosition = '';
	let stableSince = 0;
	await expect
		.poll(
			async () => {
				const cards = await cardPositions(reel);
				const position = cards.map((card) => card.left.toFixed(2)).join(',');
				if (position !== lastPosition) {
					lastPosition = position;
					stableSince = Date.now();
				}
				return {
					hasVisibleCard: cards.some((card) => card.visible > 1),
					partial: cards.filter((card) => card.visible > 1 && !card.complete),
					settled: Date.now() - stableSince >= 120,
				};
			},
			{ intervals: [100], message: `the settled carousel at ${reel.page().viewportSize()?.width}px must contain only complete cards` },
		)
		.toEqual({ hasVisibleCard: true, partial: [], settled: true });
	const visible = (await cardPositions(reel)).filter((card) => card.visible > 1);
	expect(visible.length).toBeLessThanOrEqual(2);
	return visible;
}

async function expectMediaAboveInfo(card: Locator) {
	const split = await card.evaluate((element) => {
		const listingBody = element.querySelector('[data-testid="project-card-body"]');
		const head = element.querySelector('[data-testid="proof-card-head"]');
		const links = element.querySelector('[data-testid="proof-card-links"]');
		const info = listingBody
			? (() => {
					const body = listingBody.getBoundingClientRect();
					const foot = element.querySelector('[data-testid="project-card-links"]')!.getBoundingClientRect();
					return { top: body.top, bottom: foot.bottom, height: foot.bottom - body.top };
				})()
			: (() => {
					const top = head!.getBoundingClientRect().top;
					const bottom = links!.getBoundingClientRect().bottom;
					return { top, bottom, height: bottom - top };
				})();
		return {
			card: element.getBoundingClientRect().toJSON(),
			media: element.querySelector('[data-testid$="card-image"]')!.getBoundingClientRect().toJSON(),
			info,
			listing: Boolean(listingBody),
		};
	});
	if (!split.listing) {
		expect(split.media.height).toBeLessThanOrEqual(split.info.height + 2);
	}
	expect(split.media.top).toBeGreaterThanOrEqual(split.card.top - 1);
	expect(split.media.bottom).toBeLessThanOrEqual(split.info.top + 1);
	expect(split.info.bottom).toBeLessThanOrEqual(split.card.bottom + 1);
}

async function expectPanesSideBySide(card: Locator) {
	const panes = await card.locator('[data-testid="project-hero-preview"] > *').evaluateAll((nodes) =>
		nodes.map((node) => node.getBoundingClientRect().toJSON()),
	);
	if (panes.length < 2) return;
	const [desktop, phone] = panes;
	expect(Math.abs(desktop.top - phone.top)).toBeLessThanOrEqual(1);
	expect(Math.abs(desktop.height - phone.height)).toBeLessThanOrEqual(1);
	expect(phone.left).toBeGreaterThanOrEqual(desktop.right - 1);
	expect(phone.width).toBeLessThan(desktop.width);
}

async function expectImagesFitPanes(card: Locator) {
	const images = await card.getByTestId('project-hero-preview-image').all();
	if (images.length === 0) return;
	const layout = await card.getByTestId('project-hero-preview').getAttribute('data-layout');
	expect(layout).toMatch(/^(single|desktop-mobile)$/);
	expect(images).toHaveLength(layout === 'single' ? 1 : 2);
	for (const image of images) {
		await image.scrollIntoViewIfNeeded();
		await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
		await expect.poll(() => image.evaluate((img) => img.getAnimations().every((a) => a.playState !== 'running'))).toBe(true);
		const paint = await image.evaluate((img: HTMLImageElement) => {
			const box = img.getBoundingClientRect();
			const frame = img.parentElement!;
			const outer = frame.getBoundingClientRect();
			const pane = {
				left: outer.left + frame.clientLeft,
				top: outer.top + frame.clientTop,
				width: frame.clientWidth,
				height: frame.clientHeight,
				right: outer.left + frame.clientLeft + frame.clientWidth,
				bottom: outer.top + frame.clientTop + frame.clientHeight,
			};
			const style = getComputedStyle(img);
			const cssWidth = parseFloat(style.width);
			const cssHeight = parseFloat(style.height);
			const scaleX = box.width / cssWidth;
			const scaleY = box.height / cssHeight;
			const fitScale = (style.objectFit === 'contain' ? Math.min : Math.max)(cssWidth / img.naturalWidth, cssHeight / img.naturalHeight);
			const width = img.naturalWidth * fitScale * scaleX;
			const height = img.naturalHeight * fitScale * scaleY;
			const left = box.left + (box.width - width) / 2;
			const top = style.objectFit === 'contain' ? box.top + (box.height - height) / 2 : box.top;
			const content = { left, top, width, height, right: left + width, bottom: top + height };
			const covers =
				box.left <= pane.left + 1 && box.right >= pane.right - 1 && box.top <= pane.top + 1 && box.bottom >= pane.bottom - 1 &&
				content.left <= pane.left + 1 && content.right >= pane.right - 1 && content.top <= pane.top + 1 && content.bottom >= pane.bottom - 1;
			const contained =
				content.left >= pane.left - 1 && content.right <= pane.right + 1 && content.top >= pane.top - 1 && content.bottom <= pane.bottom + 1;
			const scale = (style.scale === 'none' ? '1' : style.scale).split(/\s+/).map((value) => parseFloat(value) / (value.endsWith('%') ? 100 : 1));
			return {
				covers,
				contained,
				fit: style.objectFit,
				position: style.objectPosition,
				distortion: scaleX / scaleY,
				untransformed: new DOMMatrixReadOnly(style.transform).isIdentity,
				zoom: { x: scale[0], y: scale[1] ?? scale[0] },
				content,
				pane,
			};
		});
		if (layout === 'single') {
			expect(paint.fit).toBe('contain');
			expect(paint.position).toBe('50% 50%');
			expect(paint.contained).toBe(true);
			expect(paint.content.left + paint.content.width / 2).toBeCloseTo(paint.pane.left + paint.pane.width / 2, 0);
			expect(paint.content.top + paint.content.height / 2).toBeCloseTo(paint.pane.top + paint.pane.height / 2, 0);
			expect(Math.min(Math.abs(paint.content.width - paint.pane.width), Math.abs(paint.content.height - paint.pane.height))).toBeLessThanOrEqual(1);
			expect(paint.untransformed).toBe(true);
			expect(paint.zoom).toEqual({ x: 1, y: 1 });
		} else {
			expect(paint.fit).toBe('cover');
			expect(paint.position).toBe('50% 0%');
			expect(paint.covers).toBe(true);
		}
		expect(paint.distortion).toBeCloseTo(1, 2);
	}
}

async function boundaryMotion(reel: Locator, direction: 'prev' | 'next') {
	return reel.evaluate(async (section, dir) => {
		const cards = [...section.querySelectorAll('[data-testid="proof-slide"]')];
		const viewport = section.querySelector('[data-testid="proof-track"]')!.getBoundingClientRect();
		const control = section.querySelector<HTMLButtonElement>(`[data-testid="proof-${dir}"]`)!;
		const width = cards[0]!.getBoundingClientRect().width;
		const read = () =>
			cards.map((card) => {
				const box = card.getBoundingClientRect();
				return { x: box.left, visible: Math.min(viewport.right, box.right) - Math.max(viewport.left, box.left) > 2 };
			});
		const samples = [read()];
		control.click();
		const until = performance.now() + 1600;
		while (performance.now() < until) {
			await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
			samples.push(read());
		}
		return { width, samples };
	}, direction);
}

test.beforeEach(async ({ page }) => {
	await blockExternalRequests(page);
});

test.describe('Home projects carousel navigation and continuity', () => {
	test('featured projects show client work first, hide controls without overflow, and hold bar height pre-hydration', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		const reel = page.getByTestId('proof-reel-section');
		const titles = await reel.getByTestId('proof-card-title').allTextContents();
		expect(titles.map((title) => title.trim())).toEqual(['Café Arona', 'Vitreva', 'yesid.dev']);
		await expect(reel).not.toContainText('transitstats.ca');
		await expect(page.getByTestId('hero-transit-card')).toHaveCount(1);

		await reel.scrollIntoViewIfNeeded();
		const perView = await reel.getByTestId('proof-track').evaluate((track) => {
			const frame = track.getBoundingClientRect();
			return [...track.querySelectorAll('[data-testid="proof-card"]')].filter((card) => {
				const box = card.getBoundingClientRect();
				return box.left >= frame.left - 1 && box.right <= frame.right + 1;
			}).length;
		});
		expect(perView).toBe(page.viewportSize()!.width >= 1024 ? 2 : 1);
		await expect(reel.getByTestId('proof-controls')).toBeVisible();
		await expect(reel.getByTestId('proof-position')).toHaveText(perView === 2 ? '1 to 2 of 3' : '1 of 3');
		await expect(reel.getByTestId('proof-prev')).toBeEnabled();
		await expect(reel.getByTestId('proof-next')).toBeEnabled();

		// Pre-hydration bar height stability on /fr.
		let release!: () => void;
		const held = new Promise<void>((resolve) => { release = resolve; });
		await page.route('**/_app/immutable/entry/start.*.js', async (route) => {
			await held;
			await route.continue();
		});
		try {
			await page.goto('/fr', { waitUntil: 'domcontentloaded' });
			const bar = page.getByTestId('proof-reel-section').locator('.proof-bar');
			const height = () => bar.evaluate((node) => node.getBoundingClientRect().height);
			await expect(page.getByTestId('proof-controls')).toBeVisible();
			const before = await height();
			release();
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			await expect(page.getByTestId('proof-controls')).toBeVisible();
			expect(await height()).toBe(before);
		} finally {
			release();
		}
	});

	test('buttons, keyboard, announcements, arrows, and reload persistence work seamlessly', async ({ page, isMobile }) => {
		test.skip(isMobile, 'Keyboard journey on pointer projects.');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		const reel = page.getByTestId('proof-reel-section');
		await reel.scrollIntoViewIfNeeded();
		const next = reel.getByTestId('proof-next');
		const previous = reel.getByTestId('proof-prev');
		const position = reel.getByTestId('proof-position');
		const announcement = reel.getByTestId('proof-announcement');

		for (const control of [previous, next]) {
			await expect(control).toHaveAccessibleName(/\S/);
			expect(await control.evaluate((el) => el.tagName)).toBe('BUTTON');
		}
		await expect(announcement).toHaveAttribute('aria-live', 'polite');
		await expect(announcement).toHaveText('');
		const firstPosition = (await position.textContent())!;

		await next.focus();
		await page.keyboard.press('Enter');
		await expect(position).toHaveText(/^2 (to 3 )?of 3$/);
		await expect(announcement).toHaveText((await position.textContent())!);
		await page.keyboard.press('Enter');
		await expect(position).toHaveText(/^3 (to 1 )?of 3$/);
		await page.keyboard.press('Enter');
		await expect(position).toHaveText(firstPosition);
		await expect(next).toBeFocused();
		await previous.focus();
		await page.keyboard.press('Enter');
		await expect(position).toHaveText(/^3 (to 1 )?of 3$/);

		// Reload persistence.
		await expect.poll(() => page.evaluate(() => Number(sessionStorage.getItem('persisted:featured-card')))).toBeGreaterThan(0);
		const savedPosition = (await position.textContent())!;
		await page.reload();
		await reel.scrollIntoViewIfNeeded();
		await expect(position).toHaveText(savedPosition);

		// Arrow keys move the reel from a card's own link, keeping focus in view.
		await page.evaluate(() => sessionStorage.removeItem('persisted:featured-card'));
		await page.goto('/');
		await reel.scrollIntoViewIfNeeded();
		const firstLink = reel.getByTestId('proof-card').first().getByRole('link').first();
		await firstLink.focus();
		const before = (await position.textContent())!;
		await page.keyboard.press('ArrowRight');
		await expect(position).not.toHaveText(before);
		expect(
			await reel.getByTestId('proof-track').evaluate((track) => {
				const active = document.activeElement;
				if (!(active instanceof HTMLElement) || !track.contains(active)) return false;
				const frame = track.getBoundingClientRect();
				const action = active.getBoundingClientRect();
				return action.left >= frame.left - 1 && action.right <= frame.right + 1;
			}),
		).toBe(true);
		await page.keyboard.press('ArrowLeft');
		await expect(position).toHaveText(before);

		// Tab through to the third card brings it into view.
		const lastCard = reel.getByTestId('proof-card').nth(2);
		for (let i = 0; i < 12; i++) {
			if (await lastCard.evaluate((card) => card.contains(document.activeElement))) break;
			await page.keyboard.press('Tab');
		}
		await expect
			.poll(() =>
				lastCard.evaluate((card) => {
					const frame = card.closest('[data-testid="proof-track"]')!.getBoundingClientRect();
					const box = card.getBoundingClientRect();
					return box.left >= frame.left - 1 && box.right <= frame.right + 1;
				}),
			)
			.toBe(true);
		await expect(lastCard).toHaveCSS('transform', 'none');
	});

	test('continuous boundary motion, trackpad wheel gestures, and reduced-motion jump', async ({ page, isMobile }) => {
		test.skip(isMobile, 'Pointer and continuous motion test on desktop.');
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.goto('/');
		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		const reel = page.getByTestId('proof-reel-section');
		await reel.scrollIntoViewIfNeeded();
		await page.evaluate(() => document.fonts.ready);

		for (const [direction, sign] of [['prev', 1], ['next', -1]] as const) {
			const { samples, width } = await boundaryMotion(reel, direction);
			const deltas = samples.slice(1).flatMap((frame, i) =>
				frame.flatMap((card, j) => (card.visible && samples[i]![j]!.visible ? [(card.x - samples[i]![j]!.x) * sign] : [])),
			);
			expect(samples.every((frame) => frame.some((card) => card.visible))).toBe(true);
			expect(deltas.filter((x) => x > 1).length).toBeGreaterThan(3);
			expect(Math.min(...deltas)).toBeGreaterThanOrEqual(-1);
			expect(Math.max(...deltas)).toBeLessThan(width * 0.65);
			await expect(reel.getByTestId('proof-position')).toHaveText(direction === 'prev' ? /^3 (to 1 )?of 3$/ : /^1 (to 2 )?of 3$/);
		}

		// Horizontal wheel + Shift+wheel move carousel; vertical wheel scrolls page.
		const position = reel.getByTestId('proof-position');
		const initial = (await position.textContent())!;
		await reel.getByTestId('proof-track').hover({ position: { x: 200, y: 150 } });
		await page.mouse.wheel(500, 0);
		await expect(position).not.toHaveText(initial);
		const beforeShift = (await position.textContent())!;
		// Wheel events close together count as one gesture, so repeat until a new gesture starts.
		await page.keyboard.down('Shift');
		await expect(async () => {
			await page.mouse.wheel(0, 500);
			await expect(position).not.toHaveText(beforeShift, { timeout: 500 });
		}).toPass();
		await page.keyboard.up('Shift');
		const beforeY = await page.evaluate(() => scrollY);
		await page.mouse.wheel(0, 160);
		await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(beforeY);

		// Under reduced motion, buttons jump immediately without smooth scrolling.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		await reel.scrollIntoViewIfNeeded();
		const card = reel.getByTestId('proof-slide').first();
		const before = (await card.boundingBox())!.x;
		await reel.getByTestId('proof-next').click();
		const moved = await card.evaluate((el) => new Promise<number>((r) => requestAnimationFrame(() => r(el.getBoundingClientRect().left))));
		expect(Math.abs(moved - before)).toBeGreaterThan(20);
		const nextFrame = await card.evaluate((el) => new Promise<number>((r) => requestAnimationFrame(() => r(el.getBoundingClientRect().left))));
		expect(nextFrame).toBeCloseTo(moved, 1);
	});

	test('touch drag wraps both ends, vertical drift does not advance, and no-JS phone can swipe', async ({ page, browser, baseURL, isMobile }, info) => {
		test.skip(!isMobile, 'Touch swipe runs on touch projects.');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		const reel = page.getByTestId('proof-reel-section');
		await reel.scrollIntoViewIfNeeded();
		const track = reel.getByTestId('proof-track');
		await expect(track).toHaveAttribute('data-loop-ready', '');
		const position = reel.getByTestId('proof-position');
		const start = (await position.textContent())!;
		const touch = await page.context().newCDPSession(page);
		const swipe = async (dx: number, dy = 0) => {
			await track.scrollIntoViewIfNeeded();
			const box = (await track.boundingBox())!;
			if (dy === 0) dx = Math.sign(dx) * box.width * 0.65;
			const x = box.x + box.width * (dx > 0 ? 0.15 : 0.85);
			const y = Math.max(220, box.y + Math.min(box.height / 2, 160));
			await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
			for (let step = 1; step <= 6; step++) {
				await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * step) / 6, y: y + (dy * step) / 6 }] });
			}
			await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		};
		await swipe(30, 180);
		await expect(position).toHaveText(start);
		await swipe(60);
		await expect(position).not.toHaveText(start);
		await swipe(-60);
		await expect(position).toHaveText(start);
		await touch.detach();

		if (info.project.name === 'phone') {
			const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
			try {
				const noJsPage = await context.newPage();
				await noJsPage.goto(baseURL + '/');
				const noJsTrack = noJsPage.getByTestId('proof-track');
				await noJsTrack.scrollIntoViewIfNeeded();
				const box = (await noJsTrack.boundingBox())!;
				const y = Math.max(220, box.y + 160);
				const cdp = await context.newCDPSession(noJsPage);
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y }] });
				for (let step = 1; step <= 6; step++) {
					await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 320 - step * 40, y }] });
				}
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
				await expect.poll(() => noJsTrack.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
				await cdp.detach();
			} finally {
				await context.close();
			}
		}
	});
});

test.describe('Project card geometry, images, and row alignment', () => {
	test('whole cards keep images, facts, links, and natural/equalized rows across resizes and filtering', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit resize and multi-locale alignment matrix runs once on desktop.');
		test.setTimeout(60_000);
		await page.emulateMedia({ reducedMotion: 'reduce' });

		// Home card structure, content bounds, and pane fit across locales.
		for (const locale of PUBLISHED_LOCALES) {
			await page.setViewportSize({ width: 1440, height: 900 });
			await page.goto(locale === 'en' ? '/' : `/${locale}`);
			await page.evaluate(() => document.fonts.ready);
			const reel = page.getByTestId('proof-reel-section');
			await reel.scrollIntoViewIfNeeded();
			const visible = await expectWholeCards(reel);
			await expect(reel.locator('[data-testid$="metric-item"]')).toHaveCount(0);
			await expect(reel.getByTestId('project-card-service')).toHaveCount(0);
			for (const card of await reel.getByTestId('proof-card').all()) {
				await expect(card).toHaveAttribute('data-interactive', 'true');
				expect(await card.locator('[data-testid="proof-card-facts"] > div').count()).toBeLessThanOrEqual(3);
				const title = (await card.getByTestId('proof-card-title').textContent())!.trim();
				const link = card.getByTestId('home-project-case-study');
				await expect(link).toHaveAttribute('href', /^\/(?:fr\/|es\/)?projects\/[^/?#]+\/?$/);
				expect(await link.getAttribute('aria-label')).toContain(title);
				await expectCardContentInside(card);
				await expectMediaAboveInfo(card);
				await expectPanesSideBySide(card);
			}
			for (const card of visible) await expectImagesFitPanes(reel.getByTestId('proof-card').nth(card.index));
			if (visible.length > 1) {
				const frames = await reel.getByTestId('proof-card-image').evaluateAll((imgs) => imgs.map((img) => img.getBoundingClientRect().height));
				expect(Math.max(...frames) / Math.min(...frames)).toBeLessThan(1.1);
			}
			expect(await hasMultipleCardColumns(reel.getByTestId('proof-card'))).toBe(true);
		}

		// Resizing settles on whole cards, keeps natural single-column heights on phone, and equalizes on multi-column.
		await page.goto('/');
		const reel = page.getByTestId('proof-reel-section');
		const homeCards = reel.getByTestId('proof-card');
		const total = await homeCards.count();
		const seen = new Set<number>();
		for (const width of [390, 1080, 1440, 390]) {
			await page.setViewportSize({ width, height: 800 });
			await reel.scrollIntoViewIfNeeded();
			await expectCardRowsForLayout(homeCards, HOME_CARD_ROWS);
			const visible = await expectWholeCards(reel);
			visible.forEach((c) => seen.add(c.index));
			if (width === 390) {
				const heights = await homeCards.evaluateAll((nodes) => nodes.map((n) => Math.round(n.getBoundingClientRect().height)));
				expect(new Set(heights).size).toBeGreaterThan(1);
			}
		}
		// Advance through all cards at 1440 and verify hover preserves image panes.
		await page.setViewportSize({ width: 1280, height: 900 });
		for (let step = 0; step < total; step++) {
			for (const visible of await expectWholeCards(reel)) {
				const card = homeCards.nth(visible.index);
				await expectImagesFitPanes(card);
				await card.getByTestId('proof-card-image').hover({ force: true });
				await expectImagesFitPanes(card);
				seen.add(visible.index);
			}
			if (await reel.getByTestId('proof-next').isHidden()) break;
			await reel.getByTestId('proof-next').click();
		}
		expect(seen.size).toBe(total);

		// Listing page: card links, keyboard open, resize + filter re-alignment, light-theme first load, single visual.
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto('/projects');
		const listingCards = page.getByTestId('project-card');
		await expect(listingCards.first()).toBeVisible();
		for (const card of await listingCards.all()) {
			const title = (await card.getByRole('heading').innerText()).trim();
			await expect(card.getByTestId('project-card-case-study')).toHaveAccessibleName(`${title} case study`);
			expect(await card.evaluate((el) => el.closest('a') === null)).toBe(true);
			await expectImagesFitPanes(card);
			await expectMediaAboveInfo(card);
			await expectPanesSideBySide(card);
		}
		expect(await page.locator('[data-testid="project-hero-preview"][data-split="true"]').count()).toBeGreaterThan(0);

		await expectCardRowsForLayout(listingCards, LISTING_CARD_ROWS);
		const search = page.getByTestId('project-search-sidebar');
		await search.fill((await listingCards.first().getByRole('heading').innerText()).trim());
		await expect(listingCards).toHaveCount(1);
		await page.setViewportSize({ width: 390, height: 900 });
		await expectCardRowsForLayout(listingCards, LISTING_CARD_ROWS);
		await page.setViewportSize({ width: 1280, height: 900 });
		await search.fill('');
		await expectCardRowsForLayout(listingCards, LISTING_CARD_ROWS);

		// Keyboard navigation to detail page.
		const firstCaseLink = listingCards.first().getByTestId('project-card-case-study');
		await firstCaseLink.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByTestId('project-detail-page')).toBeVisible();

		// Single-visual project fixture stays whole and contained.
		const assertFixture = await installNavigationContentFixture(page, (data) => {
			let replacements = 0;
			for (const item of data) {
				if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
				const row = item as Record<string, number>;
				if (data[row.slug!] !== 'yesid-design' || row.image === undefined) continue;
				delete row.imageSecondary;
				delete row.imageSecondaryLight;
				replacements++;
			}
			return replacements;
		});
		await navigateWithContentFixture(page, '/projects');
		assertFixture();
		const singleCard = page.getByTestId('project-card').filter({ has: page.locator('[data-testid="project-hero-preview"][data-layout="single"]') });
		await expect(singleCard).toHaveCount(1);
		await expectImagesFitPanes(singleCard);
		await expectCardContentInside(singleCard);
	});

	test('light first load matches switching to light and images hold still under reduced motion @motion', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'reduced-motion', 'Theme/motion check runs on desktop and reduced-motion.');
		await page.addInitScript(() => localStorage.setItem('theme', 'light'));
		await page.goto('/projects');
		const images = page.getByTestId('project-hero-preview-image');
		await expect(images.first()).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
		const sources = () => images.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('src')));
		const firstLoad = await sources();
		await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
		await expect.poll(sources).not.toEqual(firstLoad);
		await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
		await expect.poll(sources).toEqual(firstLoad);

		await page.emulateMedia({ reducedMotion: 'reduce' });
		await images.first().hover({ force: true });
		expect(await images.first().evaluate((el) => el.getAnimations().length)).toBe(0);
	});
});
