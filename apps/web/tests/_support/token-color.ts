import type { Page } from '@playwright/test';

/** Resolves a colour in the root theme, independent of component-local token overrides. */
export const tokenColor = (page: Page, value: string) => page.evaluate(value => {
	const probe = document.createElement('span');
	probe.style.color = value;
	document.body.append(probe);
	const color = getComputedStyle(probe).color;
	probe.remove();
	return color;
}, value);

/** Resolves a CSS font-size custom property (e.g. '--text-title') to computed pixels. */
export const tokenPx = (page: Page, token: string) => page.evaluate(value => {
	const probe = document.body.appendChild(document.createElement('span'));
	probe.style.fontSize = value.startsWith('var(') ? value : `var(${value})`;
	const size = parseFloat(getComputedStyle(probe).fontSize);
	probe.remove();
	return size;
}, token);
