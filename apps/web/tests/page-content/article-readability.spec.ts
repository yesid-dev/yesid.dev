import { test, expect } from '@playwright/test';
import {
	gotoFirstDetail,
	blogPostLinks,
	compositedContrast,
	projectDetailLinks,
} from '../_support/helpers';

for (const kind of ['blog', 'projects'] as const) {
	test(`${kind} article reading contrast and scale`, { tag: '@theme' }, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await gotoFirstDetail(
			page,
			`/${kind}`,
			kind === 'blog' ? blogPostLinks : projectDetailLinks,
			kind === 'blog' ? 'blog-detail-page' : 'project-detail-page',
		);
		// The page action appears after content sections register during hydration.
		await expect(page.getByTestId('sections-toggle').filter({ visible: true }).first().locator('span')).toHaveCount(1);
		const bulk = page.getByTestId('sections-toggle').filter({ visible: true }).first();
		await expect(bulk).toBeEnabled();
		if ((await bulk.getAttribute('data-collapsed')) === 'true') await bulk.click();
		await expect(bulk).toHaveAttribute('data-collapsed', 'false');
		const body = page
			.locator(
				kind === 'blog'
					? '.blog-section-body:visible'
					: '.sections-column .section-body:not([data-slot="collapsible-content"]):visible',
			)
			.first();
		await expect(body).toBeVisible();

		// Exercise inherited/Markdown prose in the article owner, independent of editorial copy.
		for (const markdown of kind === 'projects' ? [false, true] : [true]) {
			const samples = await body.evaluate((element, useMarkdown) => {
				element.classList.toggle('prose-dark', useMarkdown);
				const fixture = document.createElement('div');
				fixture.innerHTML =
					'<p>Readable narrative with enough words to wrap naturally on a narrow phone.</p><ul><li>A list item retaining the same reading hierarchy.</li></ul><blockquote><p>A quoted passage with a distinct but legible treatment.</p></blockquote>';
				element.append(fixture);
				const results = [...fixture.querySelectorAll('p, li')].map((node) => {
					const style = getComputedStyle(node);
					const ancestors: string[] = [];
					for (let p: Element | null = node; p; p = p.parentElement) {
						ancestors.unshift(getComputedStyle(p).backgroundColor);
					}
					const rect = node.getBoundingClientRect();
					return {
						color: style.color,
						ancestors,
						size: parseFloat(style.fontSize),
						leading: parseFloat(style.lineHeight) / parseFloat(style.fontSize),
						left: rect.left,
						right: rect.right,
					};
				});
				fixture.remove();
				return results;
			}, markdown);
			for (const sample of samples) {
				const contrast = await compositedContrast(page, sample.color, ['#fff', ...sample.ancestors]);
				expect.soft(contrast).toBeGreaterThanOrEqual(4.5);
				expect
					.soft(sample.size)
					.toBeGreaterThanOrEqual(page.viewportSize()!.width < 1024 ? 18 : 20);
				expect.soft(sample.leading).toBeGreaterThanOrEqual(1.6);
				expect
					.soft(Math.round(sample.leading * 100) / 100)
					.toBeLessThanOrEqual(1.9);
				expect.soft(sample.left).toBeGreaterThanOrEqual(0);
				expect.soft(sample.right).toBeLessThanOrEqual(page.viewportSize()!.width);
			}
		}

		await body.evaluate((element) => {
			for (const level of [2, 3, 4]) {
				const heading = document.createElement(`h${level}`);
				heading.dataset.permalinkFixture = String(level);
				heading.innerHTML = `Fixture heading <a class="heading-anchor" href="#fixture-${level}">#</a>`;
				element.append(heading);
			}
		});
		for (const level of [2, 3, 4]) {
			const heading = body.locator(`[data-permalink-fixture="${level}"]`);
			const link = heading.locator('a');
			await link.press('Shift');
			await heading.hover();
			await expect(link).toBeFocused();
			expect(await link.evaluate(el => el.matches(':focus-visible') && el.parentElement!.matches(':hover'))).toBe(true);
			await expect(link).toHaveCSS('opacity', '1');
			expect(await link.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
		}
	});
}
