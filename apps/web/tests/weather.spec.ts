import { test, expect, type Locator, type Page } from '@playwright/test';
import { PLACES, placeAt } from '../src/lib/components/about/weather-scene.ts';
import { siteLabels } from '../src/lib/content/site-labels.ts';
import { blockExternalRequests } from './_support/helpers';

const DAY = new Date('2026-11-14T19:00:00Z');
const NIGHT_MOON = new Date('2026-11-14T23:00:00Z');
const NIGHT_DARK = new Date('2026-11-15T03:00:00Z');
const celsius = (lang: string) => new Intl.NumberFormat(lang, { style: 'unit', unit: 'celsius' }).format(12);
const LOCALES = [
	{ path: '', lang: 'en', pause: 'Pause animation', play: 'Play animation', scene: 'Montréal metro scene', condition: 'Partly cloudy', temperature: celsius('en') },
	{ path: 'fr/', lang: 'fr', pause: "Mettre l'animation en pause", play: "Relancer l'animation", scene: 'Scène du métro de Montréal', condition: 'Partiellement nuageux', temperature: celsius('fr') },
	{ path: 'es/', lang: 'es', pause: 'Pausar la animación', play: 'Reanudar la animación', scene: 'Escena del metro de Montreal', condition: 'Parcialmente nublado', temperature: celsius('es') },
] as const;

const fulfillWeather = (page: Page, icon: string, id?: number, temp = 12, condition = 'API TEXT') =>
	page.route('**/api/weather*', (r) =>
		r.fulfill({ json: id === undefined ? { temp, condition, icon } : { temp, condition, icon, id } }),
	);

async function openCard(page: Page, path: string, time: Date, icon: string, id: number, siteTheme: string) {
	await page.clock.install({ time });
	await fulfillWeather(page, icon, id);
	await page.goto(path);
	await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), siteTheme);
	const card = page.getByTestId('about-weather');
	await card.scrollIntoViewIfNeeded();
	await expect(card).toHaveAttribute('data-daypart', /day|night/);
	return card;
}

async function setPaused(card: Locator, paused: boolean) {
	const button = card.getByRole('button');
	const want = paused ? /play|relancer|reanudar/i : /pause|pausar/i;
	await expect(async () => {
		if (!want.test((await button.getAttribute('aria-label')) ?? '')) await button.click();
		expect(await button.getAttribute('aria-label')).toMatch(want);
	}).toPass({ timeout: 5000 });
}

/** Measure conservative 5th-percentile WCAG contrast against the painted card pixels behind each text run. */
async function measureContrast(page: Page, card: Locator) {
	const targets = {
		label: card.locator('h2').first(),
		city: card.locator('.weather-city'),
		temperature: card.locator('.weather-temperature'),
		condition: card.locator('.weather-condition'),
		icon: card.locator('.animation-control svg'),
	};
	const boxes: Record<string, { x: number; y: number; width: number; height: number; color: string }> = {};
	const cardBox = (await card.boundingBox())!;
	for (const [name, el] of Object.entries(targets)) {
		const runs = await el.evaluate((node) => {
			const out: Array<{ x: number; y: number; width: number; height: number; color: string }> = [];
			const walk = (n: Element) => {
				const own = [...n.childNodes].filter((c) => c.nodeType === Node.TEXT_NODE && c.textContent!.trim());
				if (own.length) {
					const range = document.createRange();
					range.setStartBefore(own[0]!);
					range.setEndAfter(own[own.length - 1]!);
					const r = range.getBoundingClientRect();
					if (r.width > 0) out.push({ x: r.x, y: r.y, width: r.width, height: r.height, color: getComputedStyle(n).color });
				}
				[...n.children].forEach(walk);
			};
			walk(node);
			if (!out.length) {
				const r = node.getBoundingClientRect();
				out.push({ x: r.x, y: r.y, width: r.width, height: r.height, color: getComputedStyle(node).color });
			}
			return out;
		});
		runs.forEach((r, i) => {
			boxes[runs.length > 1 ? `${name}#${i}` : name] = { ...r, x: r.x - cardBox.x, y: r.y - cardBox.y };
		});
	}
	await card.evaluate((el) =>
		el.querySelectorAll<HTMLElement>('.weather-text, h2, .animation-control').forEach((n) => (n.style.opacity = '0')),
	);
	const shot = await card.screenshot();
	await card.evaluate((el) =>
		el.querySelectorAll<HTMLElement>('.weather-text, h2, .animation-control').forEach((n) => (n.style.opacity = '')),
	);
	return page.evaluate(
		async ({ png, boxes }) => {
			const img = new Image();
			img.src = `data:image/png;base64,${png}`;
			await img.decode();
			const canvas = document.createElement('canvas');
			canvas.width = img.width;
			canvas.height = img.height;
			const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
			ctx.drawImage(img, 0, 0);
			const scale = img.width / document.querySelector('[data-testid="about-weather"]')!.getBoundingClientRect().width;
			const lin = (n: number) => ((n /= 255) <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
			const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
			const parse = (c: string) => {
				const srgb = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/.exec(c);
				if (srgb) return [+srgb[1]! * 255, +srgb[2]! * 255, +srgb[3]! * 255, srgb[4] === undefined ? 1 : +srgb[4]];
				const probe = document.createElement('canvas').getContext('2d')!;
				probe.fillStyle = c;
				const m = /rgba?\(([^)]+)\)/.exec(probe.fillStyle);
				if (m) return m[1]!.split(',').map(Number);
				const hex = probe.fillStyle.slice(1);
				return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(1);
			};
			const out: Record<string, { p5: number; min: number }> = {};
			for (const [name, b] of Object.entries(boxes)) {
				const [tr, tg, tb, ta = 1] = parse(b.color);
				const data = ctx.getImageData(
					Math.max(0, Math.floor(b.x * scale)),
					Math.max(0, Math.floor(b.y * scale)),
					Math.max(1, Math.ceil(b.width * scale)),
					Math.max(1, Math.ceil(b.height * scale)),
				).data;
				const ratios: number[] = [];
				for (let i = 0; i < data.length; i += 4) {
					const [br, bg, bb] = [data[i]!, data[i + 1]!, data[i + 2]!];
					const fl = lum(tr! * ta! + br * (1 - ta!), tg! * ta! + bg * (1 - ta!), tb! * ta! + bb * (1 - ta!));
					const bl = lum(br, bg, bb);
					ratios.push((Math.max(fl, bl) + 0.05) / (Math.min(fl, bl) + 0.05));
				}
				ratios.sort((a, c) => a - c);
				out[name] = { p5: +ratios[Math.floor(ratios.length * 0.05)]!.toFixed(2), min: +ratios[0]!.toFixed(2) };
			}
			return out;
		},
		{ png: shot.toString('base64'), boxes },
	);
}

test.beforeEach(async ({ page }) => {
	await blockExternalRequests(page);
});

test.describe('Weather card daypart, scenes, places, and contrast', () => {
	test('first paint wears Montréal daypart before hydration independent of site theme', async ({ browser, baseURL }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'First-paint pre-hydration check runs once on desktop.');
		for (const [time, theme, siteTheme] of [
			[NIGHT_DARK, 'dark', 'light'],
			[DAY, 'light', 'dark'],
		] as const) {
			const ctx = await browser.newContext({ baseURL });
			const p = await ctx.newPage();
			try {
				await p.clock.install({ time });
				await p.addInitScript((t) => localStorage.setItem('theme', t), siteTheme);
				await p.addInitScript(() => {
					const look = () => {
						const card = document.querySelector('[data-testid="about-weather"]');
						if (!card) return requestAnimationFrame(look);
						const cs = getComputedStyle(card);
						Reflect.set(window, 'firstFrame', {
							theme: card.getAttribute('data-theme'),
							card: cs.getPropertyValue('--card').trim(),
							color: cs.color,
							hydrated: card.hasAttribute('data-daypart'),
						});
					};
					requestAnimationFrame(look);
				});
				await p.route(/\/_app\/immutable\/.*\.js(\?.*)?$/, (r) => r.abort());
				await p.goto('/about', { waitUntil: 'domcontentloaded' });
				await expect(p.locator('html')).toHaveAttribute('data-theme', siteTheme);
				const first = await p.waitForFunction(() => Reflect.get(window, 'firstFrame')).then((h) => h.jsonValue());
				const tokens = (t: string) =>
					p.evaluate((val) => {
						const probe = document.createElement('div');
						probe.setAttribute('data-theme', val);
						probe.className = 'text-card-foreground';
						document.body.append(probe);
						const cs = getComputedStyle(probe);
						const out = { card: cs.getPropertyValue('--card').trim(), color: cs.color };
						probe.remove();
						return out;
					}, t);
				const expected = await tokens(theme);
				expect((await tokens(siteTheme)).card).not.toBe(expected.card);
				expect(first).toEqual({ theme, card: expected.card, color: expected.color, hydrated: false });
			} finally {
				await ctx.close();
			}
		}
	});

	test('weather scenes keep contrast >= 4.5:1 across storm, clear, and snow, independent of site theme', async ({ context }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit weather contrast/width/locale matrix runs once on desktop.');
		test.setTimeout(60_000);
		for (const [locale, route, width, theme] of [
			['', 'about', 1440, 'dark'],
			['fr/', '', 390, 'light'],
			['es/', 'about', 820, 'light'],
		] as const) {
			const lang = locale.startsWith('fr') ? 'fr' : locale.startsWith('es') ? 'es' : 'en';
			for (const [label, time, icon, id, daypart] of [
				['night-storm', NIGHT_MOON, '11n', 211, 'night'],
				['day-clear', DAY, '01d', 800, 'day'],
				['day-snow', DAY, '13d', 601, 'day'],
			] as const) {
				const p = await context.newPage();
				try {
					await blockExternalRequests(p);
					await p.setViewportSize({ width, height: 900 });
					await p.emulateMedia({ reducedMotion: 'no-preference' });
					const card = await openCard(p, '/' + locale + route, time, icon, id, theme);

					await expect(card).toHaveAttribute('data-daypart', daypart);
					await expect(card).toHaveClass(daypart === 'day' ? /theme-light/ : /theme-dark/);
					await expect(card.locator('[data-body]')).toHaveAttribute('data-body', daypart === 'day' ? 'sun' : 'moon');
					await expect(card).not.toContainText('API TEXT');
					if (icon === '11n') {
						await expect(card.locator('.weather-condition')).toHaveText({ en: 'Thunderstorm', fr: 'Orage', es: 'Tormenta' }[lang]);
					}
					await expect(card.locator('.weather-temperature')).toHaveText(new Intl.NumberFormat(lang, { style: 'unit', unit: 'celsius' }).format(12));
					await expect(card.locator('.weather-plate, .tile')).toHaveCount(0);
					expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

					// Identical in both site themes.
					const look = () =>
						card.evaluate((el) => {
							const cs = getComputedStyle(el);
							const t = el.querySelector('.weather-city')!;
							return [cs.backgroundColor, getComputedStyle(t).color, getComputedStyle(el.querySelector('.wx-sky')!).backgroundImage].join('|');
						});
					const before = await look();
					await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t === 'dark' ? 'light' : 'dark'), theme);
					expect(await look()).toBe(before);
					await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);

					// Settle running finite transitions cleanly, then verify contrast.
					await setPaused(card, true);
					await card.evaluate(async (el) => {
						const finite = el
							.getAnimations({ subtree: true })
							.filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
						await Promise.allSettled(finite.map((a) => a.finished));
					});
					const c = await measureContrast(p, card);
					if (label === 'night-storm') {
						await card.evaluate((el) =>
							el.getAnimations({ subtree: true }).forEach((a) => {
								if (/^weather-(flash|zap)$/.test((a as CSSAnimation).animationName)) a.currentTime = 0.623 * 11000;
							}),
						);
						for (const [k, v] of Object.entries(await measureContrast(p, card))) c[`${k}#flash`] = v;
					}
					const worst = (name: string) =>
						Math.min(...Object.entries(c).filter(([k]) => k === name || k.startsWith(`${name}#`)).map(([, v]) => v.p5));
					for (const name of ['label', 'city', 'temperature', 'condition']) {
						expect(worst(name), `${locale}${route} ${width} ${label} ${name}`).toBeGreaterThanOrEqual(4.5);
					}
					expect(worst('icon'), `${label} icon`).toBeGreaterThanOrEqual(3);
					await setPaused(card, false);
				} finally {
					await p.close();
				}
			}
		}
	});

	test('celestial bodies, sunset switch, unknown-icon offline scene, place rotation, and storm flash safety', async ({ page, context }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Clock/scene composition tests run once on desktop.');

		// Night after moonset shows stars without sun/moon.
		const nightCard = await openCard(page, '/', NIGHT_DARK, '01n', 800, 'dark');
		await expect(nightCard).toHaveAttribute('data-daypart', 'night');
		await expect(nightCard.locator('[data-body]')).toHaveCount(0);
		await expect(nightCard.locator('.wx-stars')).toBeAttached();

		// Day never draws moon.
		const dayCard = await openCard(page, '/', DAY, '02d', 801, 'light');
		await expect(dayCard.locator('[data-body]')).toHaveCount(1);
		await expect(dayCard.locator('[data-body="moon"]')).toHaveCount(0);

		// Sunset switches an open page to night.
		const sunsetCard = await openCard(page, '/', new Date('2026-11-14T21:24:00Z'), '01d', 800, 'light');
		await expect(sunsetCard).toHaveAttribute('data-daypart', 'day');
		await page.clock.fastForward(5 * 60000);
		await expect(sunsetCard).toHaveAttribute('data-daypart', 'night');
		await expect(sunsetCard).toHaveClass(/theme-dark/);

		// Storm night renders lightning bolt & lit windows; storm flash frequency stays < 3 per rolling second.
		await page.unroute('**/api/weather*');
		await fulfillWeather(page, '11n', 211, 15, 'thunderstorm');
		await page.goto('/about');
		const stormScene = page.locator('[data-testid="about-weather"] .weather-scene');
		await expect(stormScene).toHaveAttribute('data-scene', 'storm');
		await expect(stormScene.locator('.weather-bolt')).toHaveCount(1);
		await expect(stormScene.locator('.weather-windows')).toHaveCount(1);
		const flashResult = await stormScene.evaluate((el) => {
			const effects = el.getAnimations({ subtree: true }).filter((a) => /weather-flash|weather-zap/.test((a as CSSAnimation).animationName));
			effects.forEach((a) => a.pause());
			const peaks: number[] = [];
			let previous = false;
			for (let t = 0; t <= 14000; t += 4) {
				effects.forEach((a) => { a.currentTime = t; });
				const bright = Number(getComputedStyle(el.querySelector('.weather-lightning')!).opacity) > 0.3;
				if (bright && !previous) peaks.push(t);
				previous = bright;
			}
			return { peaks: peaks.length, maxPerSecond: Math.max(0, ...peaks.map((t) => peaks.filter((p) => p >= t && p < t + 1000).length)) };
		});
		expect(flashResult.peaks).toBeGreaterThan(0);
		expect(flashResult.maxPerSecond).toBeLessThan(3);

		// Unknown icon falls back to offline scene, never invented clear weather.
		await page.unroute('**/api/weather*');
		await fulfillWeather(page, '77d', undefined, 21, 'meteor shower');
		await page.goto('/about');
		const unknownCard = page.getByTestId('about-weather');
		await expect(unknownCard.locator('.weather-temperature')).toContainText('21');
		await expect(unknownCard.locator('.weather-condition')).toHaveCount(0);
		await expect(unknownCard.locator('.weather-scene')).toHaveAttribute('data-scene', 'offline');

		// Minute rotation runs, pause holds, resume catches up, reduced motion swaps instantly.
		const t0 = Date.UTC(2026, 6, 14, 3, 0); // July: seasonal balise visible
		const p = await context.newPage();
		try {
			await blockExternalRequests(p);
			await fulfillWeather(p, '01n', 800);
			await p.clock.install({ time: new Date(t0) });
			await p.goto('/');
			const card = p.getByTestId('about-weather');
			await card.scrollIntoViewIfNeeded();
			const scene = card.locator('.wx');
			await expect(scene).toHaveAttribute('data-place', placeAt(t0));
			await expect(scene.locator('.weather-skyline .weather-windows')).toHaveCount(1);
			await expect(scene.locator('.weather-skyline .wx-egg')).toBeVisible();
			await p.clock.fastForward(60000);
			await expect(scene).toHaveAttribute('data-place', placeAt(t0 + 60000));
			await card.getByRole('button').click();
			await p.clock.fastForward(120000);
			await expect(scene).toHaveAttribute('data-place', placeAt(t0 + 60000));
			await card.getByRole('button').click();
			await expect(scene).toHaveAttribute('data-place', placeAt(t0 + 180000));
			await p.emulateMedia({ reducedMotion: 'reduce' });
			await p.clock.fastForward(60000);
			await expect(scene).toHaveAttribute('data-place', placeAt(t0 + 240000));
			expect(await scene.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
			expect(PLACES.length).toBeGreaterThan(1);
		} finally {
			await p.close();
		}
	});
});

test.describe('Page animation control and reduced-motion stillness', () => {
	test('pause control is 44px clear of text, persists across pages, and preserves layout', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport/locale pause control checks run once on desktop.');
		await fulfillWeather(page, '03d', 802, 12, 'Clouds');

		for (const locale of LOCALES) {
			for (const width of [390, 1440]) {
				await page.setViewportSize({ width, height: 900 });
				await page.emulateMedia({ reducedMotion: 'no-preference' });
				await page.goto(`/${locale.path}`);
				await page.evaluate(() => sessionStorage.clear());
				await page.reload();

				const weather = page.getByTestId('about-weather');
				const pause = weather.getByRole('button', { name: locale.pause, exact: true });
				await expect(pause).toHaveCount(1);
				await expect(pause).toHaveAttribute('title', locale.pause);
				await expect(pause).toHaveText('');
				await expect(pause.getByTestId('animation-pause-icon')).toBeVisible();
				await expect(page.getByTestId('manifesto-section').getByRole('button', { name: locale.pause, exact: true })).toHaveCount(0);

				await pause.scrollIntoViewIfNeeded();
				await expect(weather.getByText(locale.temperature, { exact: true })).toBeVisible();
				await page.evaluate(() => document.fonts.ready);

				const target = (await pause.boundingBox())!;
				expect(target.height).toBeGreaterThanOrEqual(44);
				expect(target.width).toBeGreaterThanOrEqual(44);
				const tempBox = (await weather.getByText(locale.temperature, { exact: true }).boundingBox())!;
				const condBox = (await weather.getByText(locale.condition, { exact: true }).boundingBox())!;
				for (const textBox of [tempBox, condBox]) {
					const ox = Math.min(target.x + target.width, textBox.x + textBox.width) - Math.max(target.x, textBox.x);
					const oy = Math.min(target.y + target.height, textBox.y + textBox.height) - Math.max(target.y, textBox.y);
					expect(ox <= 0 || oy <= 0, 'weather control does not cover text').toBe(true);
				}

				await pause.focus();
				await page.keyboard.press('Enter');
				const play = page.getByRole('button', { name: locale.play, exact: true });
				await expect(play).toBeVisible();
				await expect(play).not.toHaveAttribute('aria-pressed');
				const keptRunning = () =>
					page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && /weather-/.test((a as CSSAnimation).animationName)).length);
				await expect.poll(keptRunning).toBe(0);

				// Session pause choice persists to /about, resumes cleanly, and is absent on /contact.
				await page.goto(`/${locale.path}about`);
				await expect(weather.getByRole('button', { name: locale.play, exact: true })).toHaveCount(1);
				await expect.poll(keptRunning).toBe(0);
				await play.click();
				await expect.poll(keptRunning).toBeGreaterThan(0);

				await page.goto(`/${locale.path}contact`);
				await expect(page.locator('.weather-scene')).toHaveCount(0);
				await expect(page.getByRole('button', { name: locale.pause, exact: true })).toHaveCount(0);
			}
		}

		// Live reduced-motion preference switches seamlessly between still metro and pin-spacer replay.
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		const dot = page.getByTestId('hero-dot-replay');
		await expect(dot).toBeEnabled();
		await dot.focus();
		await page.keyboard.press('Enter');
		const scene = page.getByRole('region', { name: 'Montréal metro scene', exact: true });
		await expect(scene).toBeFocused();
		await expect(dot).toHaveAttribute('aria-expanded', 'true');
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await expect(scene).toHaveCount(0);
		await expect(dot).toHaveAccessibleName(siteLabels.a11y.replayIntro.en);
		await dot.click();
		await expect(page.locator('.pin-spacer')).toHaveCount(1);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await expect(page.locator('.pin-spacer')).toHaveCount(0);
	});

	test('under reduced motion, weather scene renders still composition with no pause control @motion', async ({ page }) => {
		await fulfillWeather(page, '01d', 800, 24, 'clear sky');
		await page.goto('/about');
		const weather = page.getByTestId('about-weather');
		await expect(weather).toBeVisible();
		const scene = weather.locator('.weather-scene');
		await expect(scene.locator('.weather-sky')).toHaveCount(1);
		await expect(scene.locator('.weather-skyline')).toBeVisible();
		await expect(weather.getByRole('button', { name: siteLabels.a11y.animationPause.en, exact: true })).toHaveCount(0);
		const particles = weather.locator('[class*="weather-"]');
		expect(await particles.count()).toBeGreaterThan(0);
		expect(
			await weather.evaluate(
				(el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && /weather-/.test((a as CSSAnimation).animationName)).length,
			),
		).toBe(0);
	});
});
