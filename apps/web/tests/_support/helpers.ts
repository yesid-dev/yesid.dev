// Shared e2e helpers for the Playwright suite.
//
// Design rule: NEVER use page.waitForLoadState('networkidle').
// Always wait on a deterministic signal instead (a landmark locator, URL, or rAF).

import { type Page, type Locator, expect } from '@playwright/test';

/** Web3Forms submit endpoint, intercepted so contact tests never touch the network. */
export const WEB3FORMS_URL = 'https://api.web3forms.com/submit';

/** External third-party and analytics URLs aborted in offline-safe E2E specs. */
export const EXTERNAL_REQUEST_PATTERN =
	/plausible|web3forms|cal\.com|\/api\/event|\/relay\/e|cloudflareinsights|cdn-cgi\/rum|vitals\.vercel|\/_vercel\/(?:insights|speed-insights)/;

/** Abort third-party requests so specs stay hermetic and fast. */
export async function blockExternalRequests(page: Page): Promise<void> {
	await page.route(EXTERNAL_REQUEST_PATTERN, (route) => route.abort());
}

/** Wait for N browser animation frames to settle layout/styles without arbitrary sleeps. */
export async function nextFrames(page: Page, count = 2): Promise<void> {
	await page.evaluate(
		(frames) =>
			new Promise<void>((resolve) => {
				let remaining = Math.max(1, frames);
				const step = () => {
					if (--remaining <= 0) resolve();
					else requestAnimationFrame(step);
				};
				requestAnimationFrame(step);
			}),
		count,
	);
}

/** Parse CSS rgb()/rgba() string to [r, g, b] channels (0..255). */
function parseRgbChannels(cssColor: string): [number, number, number] {
	const match = cssColor.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
	if (!match) throw new Error(`Unsupported CSS color for contrast ratio: ${cssColor}`);
	return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relativeLuminance(rgb: [number, number, number]): number {
	const [r, g, b] = rgb.map((channel) => {
		const normalized = channel / 255;
		return normalized <= 0.03928
			? normalized / 12.92
			: Math.pow((normalized + 0.055) / 1.055, 2.4);
	});
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Compute WCAG 2.x contrast ratio between two CSS rgb()/rgba() color strings. */
export function wcagContrastRatio(foreground: string, background: string): number {
	const l1 = relativeLuminance(parseRgbChannels(foreground));
	const l2 = relativeLuminance(parseRgbChannels(background));
	const lighter = Math.max(l1, l2);
	const darker = Math.min(l1, l2);
	return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Contrast of a text color painted over a stack of backgrounds (bottom first),
 * composited by the browser canvas so color-mix() and alpha resolve accurately.
 */
export async function compositedContrast(page: Page, text: string, layers: string[]): Promise<number> {
	return page.evaluate(
		([fg, stack]) => {
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = 1;
			const context = canvas.getContext('2d', { willReadFrequently: true })!;
			const paint = (colours: string[]) => {
				context.clearRect(0, 0, 1, 1);
				for (const colour of colours) {
					context.fillStyle = colour;
					context.fillRect(0, 0, 1, 1);
				}
				const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
				const channel = (value: number) => {
					const c = value / 255;
					return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
				};
				return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
			};
			const background = paint(stack);
			const foreground = paint([...stack, fg]);
			const [light, dark] = background > foreground ? [background, foreground] : [foreground, background];
			return (light + 0.05) / (dark + 0.05);
		},
		[text, layers] as const,
	);
}

/**
 * Stub the Web3Forms POST. Must be called BEFORE the submit click.
 * Returns `submittedEmails` (the email of every request that reached the route).
 */
export async function mockWeb3Forms(
	page: Page,
	opts: { success?: boolean } = {},
): Promise<{ submittedEmails: string[] }> {
	const success = opts.success ?? true;
	const submittedEmails: string[] = [];
	await page.route(WEB3FORMS_URL, async (route) => {
		try {
			const body = route.request().postDataJSON?.();
			if (body?.email) submittedEmails.push(body.email);
		} catch {
			// Ignore non-JSON body.
		}
		await route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({ success }),
		});
	});
	return { submittedEmails };
}

/**
 * The contact form is rendered twice (desktop + mobile); scope to the visible terminal.
 */
export function visibleContactTerminal(page: Page): Locator {
	return page.getByTestId('contact-form-terminal').filter({ visible: true }).first();
}

/** First real project detail link on the /projects listing (excludes the listing itself). */
export const projectDetailLinks = (page: Page): Locator => page.locator('a[href^="/projects/"]');

/** First real service detail link on the /services listing. */
export const serviceDetailLinks = (page: Page): Locator => page.locator('a[href^="/services/"]');

/**
 * First real blog post link on the /blog listing. Scoped to blog-row anchors so
 * the /blog/personal corner link is excluded.
 */
export const blogPostLinks = (page: Page): Locator =>
	page.locator('a[data-testid="blog-row"][href*="/blog/"]');

/**
 * Navigate to the first real detail page under a listing and return its href.
 */
export async function gotoFirstDetail(
	page: Page,
	listingPath: string,
	links: (page: Page) => Locator,
	detailTestId: string,
): Promise<string> {
	await page.goto(listingPath);
	const link = links(page).first();
	await expect(link, `expected at least one detail link under ${listingPath}`).toBeVisible();
	const href = await link.getAttribute('href');
	expect(href, `detail link under ${listingPath} must have an href`).toBeTruthy();
	await page.goto(href!);
	await expect(page.getByTestId(detailTestId)).toBeVisible();
	return href!;
}
