import { expect, test } from '@playwright/test';

// Small-device fit guard for 360-375px phone viewports.
// Locks floating nav clearance on services and Terminus board row width.

// Reduced motion renders the home hero in its final static state (the GSAP
// intro otherwise hides the text behind an animation). Applied via media
// emulation per test rather than test.use({ reducedMotion }), which this
// Playwright version does not type on the Fixtures object.
test.beforeEach(async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function pillBottom(page: import('@playwright/test').Page): Promise<number> {
	const box = await page.getByTestId('nav-pill').boundingBox();
	if (!box) throw new Error('nav pill not found');
	return box.y + box.height;
}

test.describe('small-device fit', () => {
	// Phone-layout widths only: above 768px the desktop composition takes over.
	test.skip(({ viewport }) => !viewport || viewport.width >= 768, 'phone-layout widths only');

	test('service station strip clears the floating nav pill', async ({ page }) => {
		await page.goto('/services');
		await page.waitForLoadState('load');
		const pb = await pillBottom(page);
		// The strip's stations are the first visible control under the pill (its orange runs up behind it).
		const firstHeading = page.locator('main [data-testid="station-strip"] .station-tabs');
		await expect(firstHeading).toBeVisible();
		const top = (await firstHeading.boundingBox())!.y;
		expect(top, 'first services heading top vs pill bottom').toBeGreaterThanOrEqual(pb);
	});

	test('terminus board descriptions are full-width, not char-stacked', async ({ page }) => {
		await page.goto('/');
		const firstRow = page.locator('[data-closer-row]').first();
		await firstRow.scrollIntoViewIfNeeded();
		const desc = firstRow
			.locator('.terminal-row-desc, .terminal-row-desc-primary')
			.first();
		await expect(desc).toBeVisible();
		const w = (await desc.boundingBox())!.width;
		// The pre-fix 4-column grid starved this column to ~9-24px (one char per
		// line). The stacked mobile layout gives it a full-width line (>200px on
		// any phone); 120 is a safe floor.
		expect(w, 'terminus description column width').toBeGreaterThan(120);
	});

});
