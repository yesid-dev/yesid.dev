import { projects } from '../src/lib/content/projects';
import { siteLabels } from '../src/lib/content/site-labels';
import { test, expect } from '@playwright/test';

test.skip(({ viewport }) => viewport!.width < 1024, 'Desktop composition or viewport-independent.');

// networkidle is banned in this suite (see tests/_support/helpers.ts): against the
// live preview the contact info-terminal fires a one-shot fetch('/api/weather') +
// a DOM clock interval, so "network idle" never settles deterministically. Each
// listing's beforeEach waits on its filter-sidebar landmark (web-first,
// auto-retrying), which is the element every test in the block depends on.

// Ground truth:
//   - ProjectFilterSidebar renders FilterGroup with testIdPrefix="service-filter" /
//     "stack-filter"; FilterGroup emits data-testid=`${prefix}-${key}` on each item
//     button (so [data-testid^="service-filter-"] is correct).
//   - The Services group is startOpen (open on load); the Tech Stack group is
//     startOpen={false} (collapsed): its buttons are in the DOM but the collapse
//     wrapper intercepts pointer events, so the group header must be expanded first.
//   - Filter changes call goto({replaceState:true}) asynchronously; assert with toHaveURL.
//   - Clear control = FilterSummary button labelled "clear filters" (lowercase).
//   - Blog sidebar: date range and tags only; tag items have NO testIdPrefix and use
//     role="radio" (bits-ui ToggleGroup), so they're targeted via button.filter-btn.
//   - ListingFrame renders each sidebar once, inside .listing-filter-column (always
//     shown from 1024px, behind a toggle below it). Every sidebar/item locator below
//     is scoped to it so it stays unique AND visible at the desktop viewport.

test.describe('Project listing filters', () => {
  // Desktop sidebar = the one in .listing-filter-column (always shown >=1024px).
  const desktopSidebar = (page: import('@playwright/test').Page) =>
    page.locator('.listing-filter-column [data-testid="project-filter-sidebar"]');

  test.beforeEach(async ({ page }) => {
		// SiteRoot initializes theme on mount; SSR visibility alone is earlier.
		await page.addInitScript(() => {
			document.addEventListener('themechange', () => performance.mark('app-mounted'), { once: true });
		});
    await page.goto('/projects');
		await expect.poll(() => page.evaluate(() => performance.getEntriesByName('app-mounted').length)).toBe(1);
    await expect(desktopSidebar(page)).toBeVisible();
  });

  test('clicking a service filter button updates URL param', async ({ page }) => {
    // Services group is open by default; scope to the desktop sidebar.
    const filterBtn = desktopSidebar(page).locator('[data-testid^="service-filter-"]').first();
    await expect(filterBtn).toBeVisible();

    await filterBtn.click();

    // goto({replaceState}) runs async after the click; wait for the URL to commit.
    await expect(page).toHaveURL(/[?&]service=/);
  });

  test('clicking a stack filter button updates URL param', async ({ page }) => {
    // The Tech Stack group is collapsed by default; expand it before clicking items.
    const sidebar = desktopSidebar(page);
    const stackGroup = sidebar.getByRole('button', { name: siteLabels.projectsChrome.listing.filters.techStack.en, exact: true });
    await stackGroup.click();
    await expect(stackGroup).toHaveAttribute('aria-expanded', 'true');

    const filterBtn = sidebar.locator('[data-testid^="stack-filter-"]').first();
    await expect(filterBtn).toBeVisible();

    await filterBtn.click();

    await expect(page).toHaveURL(/[?&]stack=/);
  });

  test('typing in project search filters results in real-time', async ({ page }) => {
    const projectCards = page.locator('[data-testid="project-card"]');
    const initialCount = await projectCards.count();
    expect(initialCount).toBeGreaterThan(0);

    // A non-matching term must collapse the grid to zero and show the empty state.
    const searchInput = page.locator('[data-testid="project-search-sidebar"]');
    await searchInput.fill('zzzznomatchterm');

    await expect(projectCards).toHaveCount(0);
    await expect(page.locator('[data-testid="work-empty-state"]')).toBeVisible();

    await searchInput.fill('');
    await expect(projectCards).toHaveCount(initialCount);
  });

  test('clearing filters removes URL params and shows all results', async ({ page }) => {
    const filterBtn = desktopSidebar(page).locator('[data-testid^="service-filter-"]').first();
    await expect(filterBtn).toBeVisible();
    await filterBtn.click();
    await expect(page).toHaveURL(/[?&]service=/);

    const clearBtn = page.getByRole('button', { name: siteLabels.navChrome.shared.clearFiltersLabel.en });
    await expect(clearBtn).toBeVisible();
    await clearBtn.click();

    await expect(page).not.toHaveURL(/[?&]service=/);
  });

  test('service and stack filters narrow results using AND logic', async ({ page }) => {
    const available = projects.filter((p) => p.status !== 'private');
    const serviceIds = [...new Set(available.flatMap((p) => p.relatedServices))];
    const stacks = [...new Set(available.flatMap((p) => p.stack))];
    let pair: { serviceId: string; stack: string; byService: typeof available; both: typeof available } | undefined;
    for (const serviceId of serviceIds) {
      const byService = available.filter((p) => p.relatedServices.includes(serviceId));
      for (const stack of stacks) {
        const byStack = available.filter((p) => p.stack.includes(stack));
        const both = byService.filter((p) => p.stack.includes(stack));
        if (both.length > 0 && both.length < byService.length && both.length < byStack.length) {
          pair = { serviceId, stack, byService, both };
          break;
        }
      }
      if (pair) break;
    }
    if (!pair) throw new Error('Fixture requires a service and stack pair with a strict non-empty intersection');

    const sidebar = desktopSidebar(page);
    const cards = page.locator('[data-testid="project-card"]');

    const serviceBtn = sidebar.getByTestId(`service-filter-${pair.serviceId}`);
    await expect(serviceBtn).toBeVisible();
    await serviceBtn.click();
    await expect(page).toHaveURL(new RegExp(`[?&]service=${pair.serviceId}(?:&|$)`));
    await expect(cards).toHaveCount(pair.byService.length);

    // Expand Tech Stack and apply a stack filter that intersects the service results.
    await sidebar.getByRole('button', { name: siteLabels.projectsChrome.listing.filters.techStack.en, exact: true }).click();
    const stackBtn = sidebar.getByTestId(`stack-filter-${pair.stack}`);
    await expect(stackBtn).toBeVisible();
    await stackBtn.click();

    await expect(page).toHaveURL(new RegExp(`[?&]service=${pair.serviceId}(?:&|$)`));
    await expect(page).toHaveURL(/[?&]stack=/);
    await expect(cards).toHaveCount(pair.both.length);
    const renderedTitles = (await cards.getByRole('heading').allTextContents()).map((t) => t.trim()).sort();
    expect(renderedTitles).toEqual(pair.both.map((p) => p.title.en).sort());
  });
});

test.describe('Blog listing filters', () => {
  const desktopSidebar = (page: import('@playwright/test').Page) =>
    page.locator('.listing-filter-column [data-testid="blog-filter-sidebar"]');

  test.beforeEach(async ({ page }) => {
    await page.goto('/blog');
    const sidebar = desktopSidebar(page);
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole('button', {
      name: siteLabels.blogChrome.listing.filters.tags.en,
      exact: true
    })).toBeEnabled();
  });

  test('blog tag filter updates URL and filters posts', async ({ page }) => {
    const sidebar = desktopSidebar(page);

    // The Tags group is the sole sidebar filter and starts expanded.
    const tagsToggle = sidebar.getByRole('button', { name: siteLabels.blogChrome.listing.filters.tags.en, exact: true });
    await expect(tagsToggle).toHaveAttribute('aria-expanded', 'true');

    // The expanded Tags group contains the reset radio followed by its tag chips.
    const tagsGroup = page.locator(`[id="${await tagsToggle.getAttribute('aria-controls')}"]`);
    const tagBtn = tagsGroup.getByRole('radio').nth(1);
    await expect(tagBtn).toBeVisible();
    await tagBtn.click();

    // Tag selection updates the URL param and narrows the post list (but never to empty).
    await expect(page).toHaveURL(/[?&]tag=/);
    const blogRows = page.locator('[data-testid="blog-row"]');
    expect(await blogRows.count()).toBeGreaterThan(0);
  });

  test('blog search filters results in real-time', async ({ page }) => {
    const blogRows = page.locator('[data-testid="blog-row"]');
    const initialCount = await blogRows.count();
    expect(initialCount).toBeGreaterThan(0);

    const searchInput = page.locator('[data-testid="blog-search-sidebar"]');

    // A non-matching term must drop the list to zero, proving the search drives it.
    await searchInput.fill('zzzznomatchterm');
    await expect(blogRows).toHaveCount(0);

    // Clearing restores the full list.
    await searchInput.fill('');
    await expect(blogRows).toHaveCount(initialCount);
  });
});

test.describe('Services listing filters', () => {
  test('services page renders without crash', async ({ page }) => {
    const response = await page.goto('/services');
    expect(response?.status()).toBe(200);
    await expect(page.locator('[data-testid="nav"]')).toBeVisible();
  });
});

test.describe('Listing status announcements', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    test(`listing count announces search changes in ${locale}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'Locale search status check runs once on desktop.');
      for (const listing of ['projects', 'blog']) {
        await page.goto(`${locale === 'en' ? '' : `/${locale}`}/${listing}`);
        await expect(page.locator('html')).toHaveAttribute('data-hydrated', '');
        const status = page.getByRole('status').filter({ hasText: /\d/ });
        await expect(status).toHaveCount(1);
        const initial = await status.textContent();
        const search = page.locator('[data-slot="listing-filter-search"] input');
        await page.keyboard.press('Tab');
        await search.focus();
        expect(await search.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe('2px');
        expect(await search.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
        const toggle = page.locator('[data-slot="listing-filter-toggle"]');
        if (await toggle.isVisible()) {
          await toggle.focus();
          expect(await toggle.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe('2px');
        }
        expect(await page.locator('[data-slot="listing-filter-search"]').evaluate((el) => getComputedStyle(el).borderTopStyle)).not.toBe('dashed');
        await search.fill('zzzz-no-results');
        await expect(status).not.toHaveText(initial!);
        await expect(status).toContainText('0');
        await search.fill('');
        await expect(status).toHaveText(initial!);
      }
    });
  }
});
