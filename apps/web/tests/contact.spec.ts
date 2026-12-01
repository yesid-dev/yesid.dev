import { test, expect, type Locator, type Page } from '@playwright/test';
import {
	blockExternalRequests,
	mockWeb3Forms,
	nextFrames,
	visibleContactTerminal,
	wcagContrastRatio,
} from './_support/helpers';
import { contactContent } from '../src/lib/content/contact-page';

const fieldRegex = (field: 'name' | 'email' | 'message') =>
	new RegExp(`^(?:${Object.values(contactContent.formTerminal.fields[field].label).join('|')}):$`, 'i');

async function expectTargets(scope: Locator, state: string) {
	const controls = await scope.locator('a, button').filter({ visible: true }).all();
	expect(controls.length, `${state}: controls to measure`).toBeGreaterThan(0);
	for (const control of controls) {
		const box = (await control.boundingBox())!;
		const name = `${state}: ${(await control.textContent())?.trim()}`;
		expect(box.height, name).toBeGreaterThanOrEqual(44);
		expect(box.width, name).toBeGreaterThanOrEqual(44);
	}
}

test.describe('Contact form validation and submission', () => {
	test.skip(({ viewport }) => viewport!.width < 1024, 'Viewport-independent form behavior runs on desktop.');

	test('validates empty and malformed inputs in EN and FR without calling Web3Forms', async ({ page }) => {
		const { submittedEmails } = await mockWeb3Forms(page, { success: true });

		// French empty submit shows localized required error.
		await page.goto('/fr/contact');
		const frTerminal = visibleContactTerminal(page);
		await expect(frTerminal).toBeVisible();
		await frTerminal.getByTestId('contact-submit').click();
		await expect(page.locator('text=/✗/').first()).toContainText(
			contactContent.validation.required.fr!.replace('{field}', contactContent.formTerminal.fields.name.label.fr!),
		);

		// English empty submit marks every field invalid, focuses summary, and links to inputs.
		await page.goto('/contact');
		const form = visibleContactTerminal(page);
		await expect(form.getByTestId('contact-submit')).toBeEnabled();
		const inputs = form.getByRole('textbox');
		await expect(inputs.nth(0)).toHaveAttribute('autocomplete', 'name');
		await expect(inputs.nth(1)).toHaveAttribute('autocomplete', 'email');

		await form.getByTestId('contact-submit').click();
		const summary = form.getByTestId('contact-error-summary');
		await expect(summary).toBeFocused();
		const fieldCount = Object.keys(contactContent.formTerminal.fields).length;
		await expect(form.locator('[aria-invalid="true"]')).toHaveCount(fieldCount);
		await expect(summary).toContainText(contactContent.validation.errorSummary.en.replace('{count}', String(fieldCount)));
		for (const field of ['name', 'email', 'message'] as const) {
			await expect(
				form.getByText('✗ ' + contactContent.validation.required.en.replace('{field}', contactContent.formTerminal.fields[field].label.en)),
			).toBeVisible();
		}
		for (const link of await summary.getByRole('link').all()) {
			const box = (await link.boundingBox())!;
			expect(box.height).toBeGreaterThanOrEqual(44);
			expect(box.width).toBeGreaterThanOrEqual(44);
		}
		await summary.getByRole('link').first().press('Enter');
		await expect(inputs.nth(0)).toBeFocused();

		// Malformed email rejects submission and focuses error summary.
		await form.getByLabel(fieldRegex('name')).fill('Test User');
		await form.getByLabel(fieldRegex('message')).fill('Test message');
		const email = form.getByLabel(fieldRegex('email'));
		await email.fill('not-an-email');
		await form.getByTestId('contact-submit').click();
		expect(await email.evaluate((input: HTMLInputElement) => input.validity.typeMismatch)).toBe(true);
		await expect(summary).toBeFocused();
		await expect(email).toHaveAttribute('aria-invalid', 'true');

		await email.fill('john@nodomain');
		await form.getByTestId('contact-submit').click();
		await expect(form.getByText('✗ ' + contactContent.validation.invalidEmail.en)).toBeVisible();
		expect(submittedEmails).toEqual([]);
	});

	test('submits valid emails, announces sending once, resets cleanly, and preserves drafts on failure', async ({ page }) => {
		await blockExternalRequests(page);
		const submittedEmails: string[] = [];
		let pendingResolve: (() => void) | undefined;
		await page.route('https://api.web3forms.com/submit', async (route) => {
			try {
				const body = route.request().postDataJSON?.();
				if (body?.email) submittedEmails.push(body.email);
			} catch {
				// Ignore non-JSON body.
			}
			await new Promise<void>((resolve) => {
				pendingResolve = resolve;
			});
			await route.fulfill({ json: { success: true } });
		});

		await page.goto('/contact');
		const terminal = visibleContactTerminal(page);
		await expect(terminal.getByTestId('contact-submit')).toBeEnabled();

		await page.getByRole('status').evaluate((el) => {
			const messages: string[] = [];
			new MutationObserver(() => {
				if (el.textContent?.trim()) messages.push(el.textContent.trim());
				el.setAttribute('data-announcements', JSON.stringify(messages));
			}).observe(el, { childList: true, characterData: true, subtree: true });
		});

		const inputs = terminal.getByRole('textbox');
		await inputs.nth(0).fill('John Doe');
		await inputs.nth(1).fill('john.doe+tag@company.co.uk');
		await inputs.nth(2).fill('I would like to discuss a project.');
		await terminal.getByTestId('contact-submit').click();

		await expect(page.getByRole('status')).toContainText(/\S/);
		const sending = await page.getByRole('status').innerText();
		await expect.poll(() => Boolean(pendingResolve)).toBe(true);
		pendingResolve!();

		const success = terminal.getByTestId('contact-success');
		await expect(success).toBeVisible();
		await expect(success.getByText(contactContent.success.sent.en, { exact: false })).toBeVisible();
		await expect(success.getByTestId('contact-sent-message')).toBeFocused();
		await expect(success).not.toContainText('~ $ send --message');
		await expect(terminal.getByLabel(fieldRegex('name'))).toHaveCount(0);
		await expect(page.getByRole('status')).not.toHaveText(sending);
		await expect(page.getByRole('status')).toHaveAttribute('data-announcements', JSON.stringify([sending]));

		// Reset returns focus to the name input with cleared fields.
		await success.getByRole('button', { name: contactContent.success.resetLabel.en }).click();
		await expect(inputs.nth(0)).toBeFocused();
		await expect(terminal.getByTestId('contact-success')).toHaveCount(0);
		expect(await inputs.nth(0).inputValue()).toBe('');
		expect(await inputs.nth(1).inputValue()).toBe('');
		expect(await inputs.nth(2).inputValue()).toBe('');
		expect(submittedEmails).toEqual(['john.doe+tag@company.co.uk']);

		// API failure keeps form mounted with error marker.
		await page.unroute('https://api.web3forms.com/submit');
		await mockWeb3Forms(page, { success: false });
		await inputs.nth(0).fill('John Doe');
		await inputs.nth(1).fill('john@example.com');
		await inputs.nth(2).fill('Draft retained on failure');
		await terminal.getByTestId('contact-submit').click();
		await expect(terminal.getByTestId('contact-success')).toHaveCount(0);
		const failure = terminal.getByTestId('contact-send-error');
		await expect(failure).toBeFocused();
		await expect(failure).toContainText('✗');
		await expect(failure.getByRole('link', { name: 'contact@yesid.dev', exact: true })).toHaveAttribute('href', 'mailto:contact@yesid.dev');
		await expect(inputs.nth(2)).toHaveValue('Draft retained on failure');
		await expect(page.getByRole('status')).toBeEmpty();
	});

	test('without JavaScript offers direct email and disables submit', async ({ browser, baseURL }) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const page = await context.newPage();
		await blockExternalRequests(page);
		await page.goto(`${baseURL}/fr/contact`);
		const mailLink = visibleContactTerminal(page).getByRole('link', { name: 'contact@yesid.dev', exact: true });
		await expect(mailLink).toBeVisible();
		expect(await mailLink.evaluate((el) => el.parentElement?.textContent)).toContain('Ce formulaire nécessite JavaScript.');
		await expect(visibleContactTerminal(page).getByTestId('contact-submit')).toBeDisabled();
		await context.close();
	});

	test('hydration respects CSP on /contact and /fr/contact', async ({ page }) => {
		await page.addInitScript(() => {
			const violations: object[] = [];
			Object.assign(window, { cspViolations: violations });
			document.addEventListener('securitypolicyviolation', (event) =>
				violations.push({ blocked: event.blockedURI, directive: event.violatedDirective, source: event.sourceFile }),
			);
		});
		await blockExternalRequests(page);
		for (const path of ['/contact', '/fr/contact']) {
			await page.goto(path);
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			await expect(visibleContactTerminal(page).getByTestId('contact-submit')).toBeEnabled();
			await page.evaluate(() => window.scrollBy(0, 400));
			await nextFrames(page, 2);
			expect(await page.evaluate(() => Reflect.get(window, 'cspViolations')), path).toEqual([]);
		}
	});
});

test.describe('Contact labels, focus, hover, and touch', () => {
	test('labels focus their fields and keyboard Tab order is preserved across locales', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'phone', 'Run label/Tab focus on desktop and phone.');
		for (const locale of ['en', 'fr', 'es'] as const) {
			const path = `${locale === 'en' ? '' : `/${locale}`}/contact`;
			const labels = (['name', 'email', 'message'] as const).map(
				(field) => contactContent.formTerminal.fields[field].label[locale]!,
			);
			await page.goto(path);
			const terminal = visibleContactTerminal(page);
			await expect(terminal.getByTestId('contact-submit')).toBeEnabled();
			for (const label of labels) {
				const input = terminal.getByLabel(`${label}:`, { exact: true });
				await terminal.getByText(`${label}:`, { exact: true }).click();
				await expect(input).toBeFocused();
			}
			await terminal.getByLabel(`${labels[0]}:`, { exact: true }).focus();
			for (const label of labels.slice(1)) {
				await page.keyboard.press('Tab');
				await expect(terminal.getByLabel(`${label}:`, { exact: true })).toBeFocused();
			}
			await page.keyboard.press('Tab');
			await expect(terminal.getByTestId('contact-submit')).toBeFocused();
		}
	});

	test('field border contrast >= 3:1, 2px solid focus outline, and hover lift without halo @theme', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'light' && testInfo.project.name !== 'dark', 'Theme contrast and hover run on desktop/theme projects.');
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await blockExternalRequests(page);
		await page.goto('/contact');
		const terminal = visibleContactTerminal(page);
		const submit = terminal.getByTestId('contact-submit');
		await expect(submit).toBeEnabled();

		const input = terminal.getByRole('textbox').first();
		await input.focus();
		const colors = await input.evaluate((el) => {
			const style = getComputedStyle(el);
			return {
				border: style.borderTopColor,
				background: style.backgroundColor,
				outline: style.outlineStyle,
				width: style.outlineWidth,
			};
		});
		expect(wcagContrastRatio(colors.border, colors.background)).toBeGreaterThanOrEqual(3);
		expect(colors.outline).toBe('solid');
		expect(parseFloat(colors.width)).toBeGreaterThanOrEqual(2);

		if (testInfo.project.name === 'desktop') {
			const rest = await submit.evaluate((el) => getComputedStyle(el).backgroundColor);
			await submit.hover();
			await expect.poll(() => submit.evaluate((el) => getComputedStyle(el).translate)).toBe('0px -1px');
			const hover = await submit.evaluate((el) => {
				const style = getComputedStyle(el);
				return { background: style.backgroundColor, shadow: style.boxShadow, text: style.textShadow, filter: style.filter };
			});
			expect(hover.background).not.toBe(rest);
			expect(hover).toMatchObject({ shadow: 'none', text: 'none', filter: 'none' });
			for (const id of ['contact-booking-link', 'contact-social-calendar']) {
				const link = page.getByTestId(id);
				await link.hover();
				await expect.poll(() => link.evaluate((el) => getComputedStyle(el).translate)).toBe('0px -1px');
				expect(await link.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
			}
		}
	});

	test('touch controls keep 44px tap targets and tap adds no glow', async ({ page }, testInfo) => {
		test.skip(!['phone', 'tablet'].includes(testInfo.project.name), 'Tap is exercised on touch projects.');
		await blockExternalRequests(page);
		await page.goto('/contact');
		const terminal = visibleContactTerminal(page);
		const submit = terminal.getByTestId('contact-submit');
		await expect(submit).toBeEnabled();
		for (const control of [submit, terminal.getByTestId('contact-booking-link'), page.getByTestId('contact-social-calendar')]) {
			const box = (await control.boundingBox())!;
			expect(box.height).toBeGreaterThanOrEqual(44);
			expect(box.width).toBeGreaterThanOrEqual(44);
		}
		await submit.tap();
		await expect(terminal.getByTestId('contact-error-summary')).toBeFocused();
		expect(
			await submit.evaluate((el) => {
				const style = getComputedStyle(el);
				return { shadow: style.boxShadow, text: style.textShadow, filter: style.filter };
			}),
		).toEqual({ shadow: 'none', text: 'none', filter: 'none' });
	});
});

test.describe('Contact layout, rail, and responsive geometry', () => {
	test('desktop rail stays centered with four-dot clusters and grows cleanly in short viewports', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit viewport/resize layout checks run once on desktop.');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await blockExternalRequests(page);

		// Sticky rail geometry at 1440x1440 across locales.
		for (const locale of ['en', 'fr', 'es'] as const) {
			await page.setViewportSize({ width: 1440, height: 1440 });
			await page.goto(`${locale === 'en' ? '' : `/${locale}`}/contact`);
			await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
			await expect(visibleContactTerminal(page).getByTestId('contact-submit')).toBeEnabled();
			await page.evaluate(() => document.fonts.ready);

			const title = page.getByRole('heading', { level: 1 });
			await expect(title).toHaveAttribute('data-slot', 'rail-title-text');
			await expect.poll(() => title.evaluate((el) => getComputedStyle(el).writingMode)).toBe('vertical-rl');
			const size = await title.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
			expect(size).toBeGreaterThanOrEqual(48);
			expect(size).toBeLessThanOrEqual(56);

			const rail = page.locator('main [data-slot="listing-edge-title"]');
			expect(await rail.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
			const geometry = await title.evaluate((element) => {
				const t = element.getBoundingClientRect();
				const railEl = element.closest('[data-slot="listing-edge-title"]')!;
				const r = railEl.getBoundingClientRect();
				const section = railEl.closest('section')!;
				const accent = section.querySelector('[data-slot="listing-accent-rail"]')!.getBoundingClientRect();
				const content = section.querySelector('.contact-content')!;
				const panels = content.querySelector('.contact-panels')!.getBoundingClientRect();
				const sectionBox = section.getBoundingClientRect();
				const padding = getComputedStyle(content);
				return {
					center: Math.abs(t.top + t.height / 2 - r.top - r.height / 2),
					left: r.left,
					accentTop: accent.top + window.scrollY,
					accentBottomGap: Math.abs(sectionBox.bottom - accent.bottom),
					extraHeight: Math.abs(r.height - panels.height - parseFloat(padding.paddingBlockStart) - parseFloat(padding.paddingBlockEnd)),
				};
			});
			expect(geometry.center).toBeLessThanOrEqual(1);
			expect(geometry.left).toBeLessThan(720);
			expect(geometry.accentTop).toBeCloseTo(0, 0);
			expect(geometry.accentBottomGap).toBeLessThanOrEqual(1);
			expect(geometry.extraHeight).toBeLessThanOrEqual(1);

			const clusters = rail.locator(':scope > [aria-hidden="true"]');
			await expect(clusters).toHaveCount(2);
			const circles = await clusters.evaluateAll((roots) =>
				roots.map(
					(root) =>
						[...root.children].filter((child) => {
							const box = child.getBoundingClientRect();
							return box.width > 0 && Math.abs(box.width - box.height) < 0.5 && parseFloat(getComputedStyle(child).borderRadius) > 0;
						}).length,
				),
			);
			expect(circles).toEqual([4, 4]);
		}

		// Short desktop viewport (1280x600): panels grow with document, no internal scroll clipping.
		await page.setViewportSize({ width: 1280, height: 600 });
		await page.goto('/contact');
		const terminal = visibleContactTerminal(page);
		await expect(terminal.getByTestId('contact-submit')).toBeEnabled();
		const pill = (await page.getByTestId('nav-pill').boundingBox())!;
		const titleBox = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
		expect(titleBox.y).toBeGreaterThanOrEqual(pill.y + pill.height);
		expect(titleBox.y + titleBox.height).toBeLessThanOrEqual(600);
		await page
			.getByTestId('contact-info-terminal')
			.filter({ visible: true })
			.locator('.terminal-body')
			.evaluate((body) => {
				const p = document.createElement('p');
				p.textContent = 'Long translated information, with optional details and scheduling constraints. '.repeat(35);
				body.append(p);
			});
		for (const id of ['contact-info-terminal', 'contact-form-terminal']) {
			const body = page.getByTestId(id).filter({ visible: true }).locator('.terminal-body');
			expect(await body.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

		// Desktop window resize preserves 1/3-2/3 split, drafts, errors, and intrinsic success panel.
		await page.setViewportSize({ width: 1366, height: 600 });
		await mockWeb3Forms(page);
		await page.goto('/fr/contact');
		const frTerminal = visibleContactTerminal(page);
		const message = frTerminal.getByRole('textbox', { name: contactContent.formTerminal.fields.message.label.fr! + ':' });
		await expect(frTerminal.getByTestId('contact-submit')).toBeEnabled();
		await message.fill('Un message conservé pendant le redimensionnement. '.repeat(12));
		await frTerminal.getByTestId('contact-submit').click();
		await expect(page.locator('[data-slot="resizable-handle"], [data-pane-resizer], .contact-resize-handle')).toHaveCount(0);
		const info = page.getByTestId('contact-info-terminal').filter({ visible: true });
		const split = async () => {
			const i = (await info.boundingBox())!;
			const f = (await frTerminal.boundingBox())!;
			return i.width / (i.width + f.width);
		};
		expect(await split()).toBeCloseTo(0.33, 1);
		await page.setViewportSize({ width: 1100, height: 600 });
		expect(await split()).toBeCloseTo(0.33, 1);
		await expect(message).toHaveValue('Un message conservé pendant le redimensionnement. '.repeat(12));
		await frTerminal.getByLabel(contactContent.formTerminal.fields.name.label.fr! + ':').fill('Fixture Reader');
		await frTerminal.getByLabel(contactContent.formTerminal.fields.email.label.fr! + ':').fill('fixture@example.test');
		await frTerminal.getByTestId('contact-submit').click();
		await expect(frTerminal.getByTestId('contact-success')).toBeVisible();
		expect(await frTerminal.locator('.terminal-body').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
	});

	test('phone and tablet show 32px horizontal title above details above form, 16px inputs, and 44px controls', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Explicit responsive width matrix runs once on desktop.');
		await blockExternalRequests(page);

		// Horizontal 32px title across EN/FR/ES at 390px and 768px.
		for (const path of ['/contact', '/fr/contact', '/es/contact']) {
			for (const width of [390, 768]) {
				await page.setViewportSize({ width, height: 844 });
				await page.goto(path);
				await expect(visibleContactTerminal(page).getByTestId('contact-submit')).toBeEnabled();
				await page.evaluate(() => document.fonts.ready);
				const title = page.getByRole('heading', { level: 1 });
				expect(await title.evaluate((el) => getComputedStyle(el).writingMode)).toBe('horizontal-tb');
				expect(await title.evaluate((el) => getComputedStyle(el).fontSize), `${width}px ${path}`).toBe('32px');
				const titleBox = (await title.boundingBox())!;
				const info = (await page.getByTestId('contact-info-terminal').boundingBox())!;
				const form = (await page.getByTestId('contact-form-terminal').boundingBox())!;
				expect(titleBox.y + titleBox.height).toBeLessThanOrEqual(info.y);
				expect(info.y + info.height).toBeLessThanOrEqual(form.y);
				expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
			}
		}

		// 16px fields and >=44px targets across empty, error, failure, and sent states at 390px and 1440px.
		for (const width of [390, 1440]) {
			await page.unrouteAll({ behavior: 'ignoreErrors' });
			await blockExternalRequests(page);
			await page.setViewportSize({ width, height: 900 });
			await page.goto('/contact');
			const terminal = visibleContactTerminal(page);
			await expect(terminal.getByTestId('contact-submit')).toBeEnabled();
			const fields = terminal.getByRole('textbox');
			for (const field of await fields.all()) {
				expect(await field.evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px');
				expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
			}
			await expectTargets(terminal, `empty-${width}`);
			await expectTargets(page.getByTestId('contact-info-terminal'), `info-${width}`);

			await terminal.getByTestId('contact-submit').click();
			await expect(terminal.getByTestId('contact-error-summary')).toBeFocused();
			await expectTargets(terminal, `errors-${width}`);

			await fields.nth(0).fill('Fixture Reader');
			await fields.nth(1).fill('reader@example.test');
			await fields.nth(2).fill('A fixture message.');
			await terminal.getByTestId('contact-submit').click();
			const failure = terminal.getByTestId('contact-send-error');
			await expect(failure).toBeFocused();
			await expectTargets(failure, `not-sent-${width}`);

			await page.unrouteAll({ behavior: 'ignoreErrors' });
			await blockExternalRequests(page);
			await mockWeb3Forms(page, { success: true });
			await terminal.getByTestId('contact-submit').click();
			const success = terminal.getByTestId('contact-success');
			await expect(success.getByTestId('contact-sent-message')).toBeFocused();
			await expectTargets(success, `sent-${width}`);
			await success.getByTestId('contact-reset').click();
		}
	});
});
