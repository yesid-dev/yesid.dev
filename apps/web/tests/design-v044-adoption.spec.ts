import { test, expect, type Locator, type Page } from '@playwright/test';

async function styles(target: Locator) {
 return target.evaluate(el => {
  const s = getComputedStyle(el);
  // Kit buttons lift through the `translate` property (Tailwind v4), cards through `transform`.
  return { shadow: s.boxShadow, textShadow: s.textShadow, filter: s.filter, transform: s.transform, translate: s.translate, border: s.borderColor, color: s.color };
 });
}
async function checkHover(page: Page, trigger: Locator, target = trigger, staticShadow = false) {
 await trigger.scrollIntoViewIfNeeded();
 await page.mouse.move(0, 0);
 await page.waitForTimeout(400);
 const before = await styles(target);
 await trigger.hover();
 await page.waitForTimeout(400);
 const after = await styles(target);
 expect(after.shadow).toBe(before.shadow);
 expect(after.textShadow).toBe(before.textShadow);
 expect(after.filter).toBe(before.filter);
 if (!staticShadow) expect(after.shadow === 'none' || after.shadow.includes('inset')).toBe(true);
 expect(after.transform !== before.transform || after.translate !== before.translate || after.border !== before.border || after.color !== before.color).toBe(true);
 return { before, after };
}
for (const theme of ['light', 'dark']) {
 test(`hover keeps lift or colour without added shadow in ${theme}`, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Hover is exercised on the desktop pointer project.');
  await page.addInitScript(theme => localStorage.setItem('theme', theme), theme);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
  await page.locator('html').evaluate((el, theme) => el.setAttribute('data-theme', theme), theme);
  const evidence: Record<string, unknown> = {};
  evidence.regenerate = await checkHover(page, page.getByTestId('hero-regenerate'), undefined, true);
  evidence.home = await checkHover(page, page.locator('.service-card').first());
  // The shared card keeps its lift while its drawing owns the morph interaction.
  const panel = page.locator('[data-testid="service-svg-panel"]:visible').first();
  await page.mouse.move(0, 0);
  await panel.hover();
  await expect.poll(() => panel.locator('svg').evaluate(svg => new Set([...svg.querySelectorAll('path')].map(path => path.getAttribute('d'))).size)).toBe(1);
  await page.goto('/projects');
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
  evidence.project = await checkHover(page, page.locator('.project-card').first(), page.locator('.project-card .card-surface').first());
  await page.goto('/projects/transit-data-pipeline');
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
  evidence.badge = await checkHover(page, page.getByTestId('work-service-badge').first());
  await page.goto('/services');
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
  evidence.service = await checkHover(page, page.locator('.deep-dive-cta:visible').first());
  await page.goto('/blog');
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
  const row = page.getByTestId('blog-row').first();
  await expect(row.locator('[data-slot="card"]')).toHaveAttribute('data-interactive', 'true');
  evidence.blog = await checkHover(page, row, row.locator('[data-slot="card"]'));
  await test.info().attach('computed-hover-styles', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
 });
}
for (const theme of ['light', 'dark']) {
 test(`mobile demo example responds to a tap in ${theme}`, async ({ page }, testInfo) => {
  test.skip(!['phone', 'tablet'].includes(testInfo.project.name), 'Tap is exercised on touch projects.');
  await page.addInitScript(theme => localStorage.setItem('theme', theme), theme);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
  const figures = page.getByTestId('hero-transit-figures');
  const initial = await figures.textContent();
  await page.getByTestId('hero-regenerate').tap();
  await expect(figures).not.toHaveText(initial!);
  await page.getByTestId('hero-cta-project').tap();
  await expect(page).toHaveURL(/\/contact$/);
 });
}
for (const locale of ['en', 'fr', 'es']) {
 test(`header priority and fit in ${locale}`, async ({ page }) => {
  for (const width of [500, 550, 599, 600]) {
   await page.setViewportSize({ width, height: 900 });
   await page.goto(locale === 'en' ? '/' : `/${locale}`);
   await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
   await page.evaluate(() => document.fonts.ready);
   const pill = page.getByTestId('nav-pill').filter({ visible: true });
   const links = pill.locator('.nav-pill-link:visible');
   await expect(links, `visible pill links at ${width}px`).toHaveCount(width < 600 ? 1 : 3);
   if (width < 600) expect(await links.getAttribute('href')).toMatch(/contact/);
   expect(await pill.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1;
   })).toBe(true);
   await page.getByTestId('nav-menu-toggle').filter({ visible: true }).click();
   const menu = page.locator('.menu-content').filter({ visible: true });
   const collapsed = menu.locator('button[aria-expanded="false"]');
   while ((await collapsed.count()) > 0) {
    await collapsed.first().click();
   }
   await expect(menu.locator('a[href$="/services"]')).toBeVisible();
   await expect(menu.locator('a[href$="/projects"]')).toBeVisible();
   await page.keyboard.press('Escape');
  }
 });
}
