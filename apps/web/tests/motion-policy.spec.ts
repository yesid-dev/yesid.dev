import { test, expect } from '@playwright/test';
import { fixturePostPath, fixtureProject, fixtureService } from './_support/content-fixtures';
import { blockExternalRequests, nextFrames } from './_support/helpers';
import {
	readRunningAnimations,
	shared,
	weatherMotionRules,
	unexpectedLoops,
	unexpectedFinite,
} from './_support/motion-inventory';
import { sitePages } from '../src/lib/content/site-pages';

test.beforeEach(({}, testInfo) => {
	test.skip(testInfo.project.name !== 'desktop', 'Motion policy and explicit viewport inventory run once on desktop.');
});

const closerScene = `<style>@keyframes policy-loop {from{height:10px}to{height:30px}} section>*{width:10px;height:10px}</style><section data-testid="closer-section"><div class="construction-extension"></div><div data-slot="closer-floodlight"></div><div class="closer-beam"></div><span data-construction-prop="fixture"><svg width="10" height="10"></svg></span></section>`;

const weatherScene = `<style>
@keyframes wx-place-in {from{opacity:0}to{opacity:1}}
@keyframes wx-place-out {from{opacity:1}to{opacity:0}}
@keyframes weather-fall {from{transform:translateY(0)}to{transform:translateY(10px)}}
@keyframes policy-loop {from{height:10px}to{height:20px}}
svg,.wx,.wx-sky,.wx-veil{width:20px;height:20px}.weather-card{background-color:rgb(10,10,10);color:rgb(10,10,10)}
</style><section class="weather-card" data-testid="about-weather"><div class="wx weather-scene"><svg class="wx-place wx-place-enter"></svg><svg class="wx-place wx-place-exit"></svg><div class="wx-sky"></div><div class="wx-veil"></div><div class="wx-precip"><svg></svg></div></div></section><svg data-outside class="wx-place wx-place-enter"></svg><div class="wx weather-scene"><div class="wx-precip"><svg data-outside-loop></svg></div></div>`;

test.describe('motion allowlist and rejection rules', () => {
	test('infinite animations on every kept closing target are rejected', async ({ page }) => {
		await page.setContent(closerScene);
		await page.evaluate(() => {
			for (const el of document.querySelectorAll<HTMLElement | SVGElement>('.construction-extension,[data-slot="closer-floodlight"],.closer-beam,svg')) {
				el.style.animation = 'policy-loop 10s linear infinite';
			}
		});
		await expect.poll(async () => unexpectedLoops(await page.evaluate(readRunningAnimations, weatherMotionRules)).length).toBe(4);
		const rejected = unexpectedLoops(await page.evaluate(readRunningAnimations, weatherMotionRules));
		expect(rejected.every(a => a.loop && !a.closingTransition)).toBe(true);
	});

	test('unrelated transitions fail on the same targets while named scroll transitions pass', async ({ page }) => {
		await page.setContent(closerScene);
		await page.evaluate(() => {
			const nodes = [...document.querySelectorAll<HTMLElement | SVGElement>('.construction-extension,[data-slot="closer-floodlight"],.closer-beam,svg')];
			for (const el of nodes) {
				el.style.transition = 'none';
				el.style.width = '10px';
				el.style.height = '10px';
				el.style.translate = '0px';
				el.style.scale = '1';
				el.style.transform = 'translateY(0px)';
			}
			document.body.getBoundingClientRect();
			for (const el of nodes) el.style.transition = 'width 10s linear,height 10s linear,translate 10s linear,scale 10s linear,transform 10s linear';
			document.body.getBoundingClientRect();
			for (const el of nodes) el.style.width = '30px';
			nodes[0]!.style.height = '30px';
			nodes[1]!.style.translate = '1px';
			nodes[2]!.style.height = '30px';
			nodes[2]!.style.scale = '1.2';
			nodes[3]!.style.transform = 'translateY(1px)';
		});
		await expect.poll(async () => unexpectedFinite(await page.evaluate(readRunningAnimations, weatherMotionRules)).length).toBe(4);
		const records = await page.evaluate(readRunningAnimations, weatherMotionRules);
		const rejected = unexpectedFinite(records);
		expect(rejected.every(a => a.name === 'transition:width' && !a.closingTransition && !a.loop)).toBe(true);
		expect(records.filter(a => a.closingTransition)).toHaveLength(5);
	});

	test('only source-named finite weather effects pass on their exact card targets', async ({ page }) => {
		await page.setContent(weatherScene);
		await page.evaluate(() => {
			document.querySelector<SVGElement>('.wx-place-enter')!.style.animation = 'wx-place-in 10s linear';
			document.querySelector<SVGElement>('.wx-place-exit')!.style.animation = 'wx-place-out 10s linear';
			const card = document.querySelector<HTMLElement>('.weather-card')!;
			const scene = card.querySelector<HTMLElement>('.wx')!;
			scene.style.opacity = '0.2';
			document.body.getBoundingClientRect();
			scene.style.transition = 'opacity 10s linear';
			card.style.transition = 'background-color 10s linear,color 10s linear';
			scene.style.opacity = '0.8';
			card.style.backgroundColor = 'rgb(240,240,240)';
			card.style.color = 'rgb(240,240,240)';
		});
		await expect.poll(async () => (await page.evaluate(readRunningAnimations, weatherMotionRules)).filter(a => a.weatherTransition).length).toBe(5);
		const records = await page.evaluate(readRunningAnimations, weatherMotionRules);
		expect(unexpectedFinite(records)).toEqual([]);
		expect(unexpectedLoops(records)).toEqual([]);
		expect(records.map(a => a.name).sort()).toEqual(['wx-place-in', 'wx-place-out', 'transition:opacity', 'transition:background-color', 'transition:color'].sort());
	});

	test('infinite weather-card decoration fails even with a finite effect name or a loop name on the wrong target', async ({ page }) => {
		await page.setContent(weatherScene);
		await page.evaluate(() => {
			document.querySelector<SVGElement>('.wx-place-enter')!.style.animation = 'wx-place-in 10s linear infinite';
			document.querySelector<SVGElement>('.wx-place-exit')!.style.animation = 'weather-fall 10s linear infinite';
			document.querySelector<HTMLElement>('.wx-sky')!.style.animation = 'policy-loop 10s linear infinite';
			document.querySelector<SVGElement>('.wx-precip > svg')!.style.animation = 'weather-fall 10s linear infinite';
			document.querySelector<SVGElement>('[data-outside-loop]')!.style.animation = 'weather-fall 10s linear infinite';
		});
		await expect.poll(async () => unexpectedLoops(await page.evaluate(readRunningAnimations, weatherMotionRules)).length).toBe(4);
		const records = await page.evaluate(readRunningAnimations, weatherMotionRules);
		const rejected = unexpectedLoops(records);
		expect(rejected.every(a => a.loop && !a.weatherTransition && !a.weatherLoop)).toBe(true);
		expect(rejected.map(a => a.name).sort()).toEqual(['wx-place-in', 'weather-fall', 'weather-fall', 'policy-loop'].sort());
		expect(records.filter(a => a.weatherLoop)).toHaveLength(1);
	});

	test('weather names outside the card and repeating or unrelated finite effects still fail', async ({ page }) => {
		await page.setContent(weatherScene);
		await page.evaluate(() => {
			document.querySelector<SVGElement>('.wx .wx-place-enter')!.style.animation = 'policy-loop 10s linear';
			document.querySelector<SVGElement>('.wx .wx-place-exit')!.style.animation = 'wx-place-out 10s linear 2';
			document.querySelector<SVGElement>('[data-outside]')!.style.animation = 'wx-place-in 10s linear';
			const scene = document.querySelector<HTMLElement>('.wx')!;
			const sky = scene.querySelector<HTMLElement>('.wx-sky')!;
			const veil = scene.querySelector<HTMLElement>('.wx-veil')!;
			sky.style.animation = 'wx-place-out 10s linear';
			veil.style.opacity = '0.2';
			document.body.getBoundingClientRect();
			scene.style.transition = 'width 10s linear';
			veil.style.transition = 'opacity 10s linear';
			scene.style.width = '30px';
			veil.style.opacity = '0.8';
		});
		await expect.poll(async () => unexpectedFinite(await page.evaluate(readRunningAnimations, weatherMotionRules)).length).toBe(6);
		const rejected = unexpectedFinite(await page.evaluate(readRunningAnimations, weatherMotionRules));
		expect(rejected.every(a => !a.weatherTransition && !a.loop)).toBe(true);
		expect(rejected.map(a => a.name).sort()).toEqual(['policy-loop', 'wx-place-in', 'wx-place-out', 'wx-place-out', 'transition:width', 'transition:opacity'].sort());
	});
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
	...sitePages.filter(p => p.path.startsWith('/legal/')).map(p => p.path),
	'/dev-27-missing',
];
const localizedRoutes = (['fr', 'es'] as const).flatMap(locale => [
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
						await page.evaluate(f => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), fraction);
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
							return [...document.querySelectorAll('*')].flatMap(el =>
								['', '::before', '::after'].flatMap(pseudo => {
									const s = getComputedStyle(el, pseudo || null);
									if (s.animationName === 'none') return [];
									const name = s.animationName.replace(/^svelte-[^-]+-/, '');
									const selector = Object.hasOwn(rules.loops, name) ? rules.loops[name] : '';
									const card = el.closest(rules.card);
									const scene = el.closest(rules.scene);
									const weatherLoop = Boolean(!pseudo && card && scene?.closest(rules.card) === card && selector && el.matches(selector));
									return [{
										target: describe(el) + pseudo,
										name: s.animationName,
										iterations: s.animationIterationCount,
										state: s.animationPlayState,
										weatherLoop,
									}];
								}),
							);
						}, weatherMotionRules);
						samples.push({ animations, css });
					}

					const allAnimations = samples.flatMap(s => s.animations);
					expect(unexpectedLoops(allAnimations), `${path} (${width}px) unexpected loops`).toEqual([]);
					await expect(page.locator('.manifesto__flow-line, .manifesto__flow-line-v')).toHaveCount(0);
					const cssLoops = samples.flatMap(s => s.css).filter(a => a.iterations.split(',').some(n => n.trim() === 'infinite'));
					expect(
						cssLoops.filter(a => !a.weatherLoop
							&& !(shared.test(normalize(a.name)) && /stop-label|terminal-signal|status-dot|light-a|light-b|terminal-cursor|metro-station|separator/.test(a.target))),
						`${path} (${width}px) disallowed CSS loops`,
					).toEqual([]);
					expect(unexpectedFinite(allAnimations), `${path} (${width}px) unexpected finite animations`).toEqual([]);
					expect(allAnimations.some(a => /train-bob/.test(a.name))).toBe(false);
					expect(await page.locator('main .terminal-cursor').count()).toBe(path.includes('dev-27-missing') ? 1 : 0);

					await page.emulateMedia({ reducedMotion: 'reduce' });
					await expect.poll(() =>
						page.evaluate(() =>
							document.getAnimations()
								.filter(a => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity)
								.map(a => (a as CSSAnimation).animationName),
						),
					).toEqual([]);
					await expect.poll(() =>
						page.evaluate(cardSelector =>
							[...document.querySelectorAll(cardSelector)].flatMap(card =>
								card.getAnimations({ subtree: true })
									.filter(a => a.playState === 'running')
									.map(a => (a instanceof CSSAnimation ? a.animationName : a instanceof CSSTransition ? `transition:${a.transitionProperty}` : 'WebAnimation')),
							),
						weatherMotionRules.card),
					).toEqual([]);
				}
			});
		}
	}
});
