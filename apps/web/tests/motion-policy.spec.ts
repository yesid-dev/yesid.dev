import { test, expect } from '@playwright/test';
import { fixturePostPath, fixtureProject, fixtureService } from './_support/content-fixtures';
import { blockExternalRequests, nextFrames } from './_support/helpers';
import { sitePages } from '../src/lib/content/site-pages';

const shared = /^(?:led-pulse|pulse-glow|blink-light|terminal-blink|station-ping|gradient-flow)(?:-|$)/;

type WeatherMotionRules = {
	card: string;
	scene: string;
	loops: Record<string, string>;
	finite: Record<string, string>;
	transitions: Record<string, string>;
};

// Exact source selectors from weather/weather-scene.css and AboutWeather.svelte.
const weatherMotionRules: WeatherMotionRules = {
	card: '[data-testid="about-weather"].weather-card',
	scene: '.wx.weather-scene',
	loops: {
		'weather-drift-l': 'div.wx-cloud-layer',
		'weather-drift-r': 'div.wx-cloud-layer.wx-ltr',
		'weather-gust': 'div.wx-cloud-gust.wx-gusty',
		'weather-fall': '.wx-precip > svg',
		'weather-haze': 'div.wx-fogbank',
		'weather-flash': 'div.wx-flash',
		'weather-zap': 'svg.wx-bolt',
	},
	finite: {
		'wx-place-in': 'svg.wx-place.wx-place-enter',
		'wx-place-out': 'svg.wx-place.wx-place-exit',
	},
	transitions: {
		opacity: '.wx.weather-scene',
		'background-color': '[data-testid="about-weather"].weather-card',
		color: '[data-testid="about-weather"].weather-card',
	},
};

function readRunningAnimations(rules: WeatherMotionRules) {
	const describe = (el: Element | null) =>
		el
			? `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.getAttribute('data-slot') ? '[data-slot=' + el.getAttribute('data-slot') + ']' : ''}.${el.getAttribute('class') ?? ''}`
			: 'unknown';
	return document
		.getAnimations()
		.filter((a) => {
			if (a.playState !== 'running') return false;
			// Scroll-driven ViewTimeline/ScrollTimeline scrubs advance only with scroll, not wall time.
			if (a.timeline && !(a.timeline instanceof DocumentTimeline)) return false;
			return true;
		})
		.map((a) => {
			const effect = a.effect as KeyframeEffect | null;
			const target = effect?.target as Element | null;
			const name =
				a instanceof CSSAnimation
					? a.animationName.replace(/^svelte-[^-]+-/, '')
					: a instanceof CSSTransition
						? `transition:${a.transitionProperty}`
						: 'WebAnimation';
			const property = a instanceof CSSTransition ? a.transitionProperty : '';
			const loop = effect?.getTiming().iterations === Infinity;
			const card = target?.closest(rules.card);
			const scene = target?.closest(rules.scene);
			const inScene = Boolean(card && scene?.closest(rules.card) === card);
			const loopTarget = Object.hasOwn(rules.loops, name) ? rules.loops[name] : '';
			const finiteTarget = Object.hasOwn(rules.finite, name) ? rules.finite[name] : '';
			const transitionTarget = Object.hasOwn(rules.transitions, property) ? rules.transitions[property] : '';
			const weatherLoop = Boolean(
				!effect?.pseudoElement && inScene && a instanceof CSSAnimation && loopTarget && target?.matches(loopTarget),
			);
			const weatherTransition = Boolean(
				effect?.getTiming().iterations === 1 &&
					!effect?.pseudoElement &&
					card &&
					((inScene && a instanceof CSSAnimation && finiteTarget && target?.matches(finiteTarget)) ||
						(a instanceof CSSTransition &&
							(inScene || target === card) &&
							transitionTarget &&
							target?.matches(transitionTarget))),
			);
			// The retained closing scene follows scroll; it can still be settling when sampled.
			const closingTransition = Boolean(
				target?.closest('[data-testid="closer-section"]') &&
					((property === 'height' && target.matches('.construction-extension, .closer-beam')) ||
						(property === 'translate' && target.matches('[data-slot="closer-floodlight"]')) ||
						(property === 'scale' && target.matches('.closer-beam')) ||
						(property === 'transform' && target.matches('[data-construction-prop] > svg'))),
			);
			return {
				name,
				loop,
				target: describe(target),
				closingTransition,
				weatherLoop,
				weatherTransition,
				weatherCard: Boolean(card),
				shared: Boolean(
					target?.closest(
						'[data-slot="stop-label"], [data-slot="error-page"], [data-testid="footer"], [data-slot="terminal-panel"], [data-slot="metro-station"], [data-slot="separator"]',
					),
				),
			};
		});
}

type Motion = ReturnType<typeof readRunningAnimations>[number];
const unexpectedLoops = (records: readonly Motion[]) =>
	records.filter((a) => a.loop && !(shared.test(a.name) && a.shared) && !a.weatherLoop);
const unexpectedFinite = (records: readonly Motion[]) =>
	records.filter(
		(a) =>
			!a.loop &&
			!a.closingTransition &&
			!a.weatherTransition &&
			(a.weatherCard || !['draw', 'post-swing', 'board-settle', 'transition:opacity'].includes(a.name)),
	);

test.beforeEach(({}, testInfo) => {
	test.skip(testInfo.project.name !== 'desktop', 'Motion policy and explicit viewport inventory run once on desktop.');
});

test('motion classifier accepts allowlisted weather loops and rejects disallowed loops and finite animations', async ({ page }) => {
	await page.setContent(`<style>
@keyframes weather-fall {from{transform:translateY(0)}to{transform:translateY(10px)}}
@keyframes policy-loop {from{height:10px}to{height:20px}}
svg,.wx,.wx-sky{width:20px;height:20px}
</style>
<section class="weather-card" data-testid="about-weather"><div class="wx weather-scene"><div class="wx-precip"><svg data-allowed></svg></div><div class="wx-sky" data-bad-finite></div></div></section>
<svg data-outside-loop></svg>`);
	await page.evaluate(() => {
		document.querySelector<SVGElement>('[data-allowed]')!.style.animation = 'weather-fall 10s linear infinite';
		document.querySelector<SVGElement>('[data-outside-loop]')!.style.animation = 'weather-fall 10s linear infinite';
		document.querySelector<HTMLElement>('[data-bad-finite]')!.style.animation = 'policy-loop 10s linear';
	});
	await expect.poll(async () => (await page.evaluate(readRunningAnimations, weatherMotionRules)).length).toBe(3);
	const records = await page.evaluate(readRunningAnimations, weatherMotionRules);
	expect(records.filter((a) => a.weatherLoop)).toHaveLength(1);
	expect(unexpectedLoops(records).map((a) => a.name)).toEqual(['weather-fall']);
	expect(unexpectedFinite(records).map((a) => a.name)).toEqual(['policy-loop']);
});

const coreRoutes = [
	'/',
	'/about',
	'/services',
	`/services/${fixtureService.id}`,
	'/projects',
	`/projects/${fixtureProject.slug}`,
	'/blog',
	'/blog/personal',
	fixturePostPath('en'),
	'/contact',
	...sitePages.filter((p) => p.path.startsWith('/legal/')).map((p) => p.path),
	'/dev-27-missing',
];
const localizedRoutes = (['fr', 'es'] as const).flatMap((locale) => [
	`/${locale}`,
	`/${locale}/about`,
	`/${locale}/contact`,
	fixturePostPath(locale),
]);
const normalize = (name: string) => name.replace(/^svelte-[^-]+-/, '');

test.describe('route decorative motion inventory and reduced-motion stillness', () => {
	for (const width of [390, 1440] as const) {
		for (const [groupName, routes] of [['core', coreRoutes], ['localized', localizedRoutes]] as const) {
			test(`${groupName} routes obey decorative motion policy at ${width}px`, async ({ page }) => {
				test.setTimeout(90_000);
				await blockExternalRequests(page);
				await page.setViewportSize({ width, height: 900 });

				for (const path of routes) {
					await page.emulateMedia({ reducedMotion: 'no-preference' });
					const response = await page.goto(path);
					expect(response?.status(), `${path} status`).toBe(path.includes('dev-27-missing') ? 404 : 200);
					await expect(page.locator('main')).toBeVisible();

					const samples = [];
					for (const fraction of [0, 0.35, 0.7, 1]) {
						await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), fraction);
						await nextFrames(page, 2);
						// Let scroll-spy active-state color transitions on station tabs / TOC items finish before sampling.
						await page.evaluate(async () => {
							const spyTransitions = document.getAnimations().filter((a) => {
								if (!(a instanceof CSSTransition) || a.playState !== 'running') return false;
								const target = (a.effect as KeyframeEffect | null)?.target;
								return target instanceof Element && target.matches('.station-tab, .toc-item');
							});
							await Promise.allSettled(spyTransitions.map((a) => a.finished));
						});
						const animations = await page.evaluate(readRunningAnimations, weatherMotionRules);
						const css = await page.evaluate((rules) => {
							const describe = (el: Element | null) =>
								el
									? `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.getAttribute('data-slot') ? '[data-slot=' + el.getAttribute('data-slot') + ']' : ''}.${el.getAttribute('class') ?? ''}`
									: 'unknown';
							return [...document.querySelectorAll('*')].flatMap((el) =>
								['', '::before', '::after'].flatMap((pseudo) => {
									const s = getComputedStyle(el, pseudo || null);
									if (s.animationName === 'none') return [];
									const name = s.animationName.replace(/^svelte-[^-]+-/, '');
									const selector = Object.hasOwn(rules.loops, name) ? rules.loops[name] : '';
									const card = el.closest(rules.card);
									const scene = el.closest(rules.scene);
									const weatherLoop = Boolean(
										!pseudo && card && scene?.closest(rules.card) === card && selector && el.matches(selector),
									);
									return [
										{
											target: describe(el) + pseudo,
											name: s.animationName,
											iterations: s.animationIterationCount,
											state: s.animationPlayState,
											weatherLoop,
										},
									];
								}),
							);
						}, weatherMotionRules);
						samples.push({ animations, css });
					}

					const allAnimations = samples.flatMap((s) => s.animations);
					expect(unexpectedLoops(allAnimations), `${path} (${width}px) unexpected loops`).toEqual([]);
					await expect(page.locator('.manifesto__flow-line, .manifesto__flow-line-v')).toHaveCount(0);
					const cssLoops = samples
						.flatMap((s) => s.css)
						.filter((a) => a.iterations.split(',').some((n) => n.trim() === 'infinite'));
					expect(
						cssLoops.filter(
							(a) =>
								!a.weatherLoop &&
								!(
									shared.test(normalize(a.name)) &&
									/stop-label|terminal-signal|status-dot|light-a|light-b|terminal-cursor|metro-station|separator/.test(a.target)
								),
						),
						`${path} (${width}px) disallowed CSS loops`,
					).toEqual([]);
					expect(unexpectedFinite(allAnimations), `${path} (${width}px) unexpected finite animations`).toEqual([]);
					expect(allAnimations.some((a) => /train-bob/.test(a.name))).toBe(false);
					expect(await page.locator('main .terminal-cursor').count()).toBe(path.includes('dev-27-missing') ? 1 : 0);

					await page.emulateMedia({ reducedMotion: 'reduce' });
					await expect
						.poll(() =>
							page.evaluate(() =>
								document
									.getAnimations()
									.filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity)
									.map((a) => (a as CSSAnimation).animationName),
							),
						)
						.toEqual([]);
					await expect
						.poll(() =>
							page.evaluate(
								(cardSelector) =>
									[...document.querySelectorAll(cardSelector)].flatMap((card) =>
										card
											.getAnimations({ subtree: true })
											.filter((a) => a.playState === 'running')
											.map((a) =>
												a instanceof CSSAnimation
													? a.animationName
													: a instanceof CSSTransition
														? `transition:${a.transitionProperty}`
														: 'WebAnimation',
											),
									),
								weatherMotionRules.card,
							),
						)
						.toEqual([]);
				}
			});
		}
	}
});
