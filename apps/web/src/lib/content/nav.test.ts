import { describe, it, expect } from 'vitest';
import { navLinks, menuItems, footerLinks, errorPageContent } from './nav.js';

describe('navLinks', () => {
	// Navigation order and copy are CMS-owned, so assertions cover structure.
	it('contains the 3 header nav links (Services, Projects, Contact)', () => {
		expect(navLinks).toHaveLength(3);
		const hrefs = navLinks.map((l) => l.href).sort();
		expect(hrefs).toEqual(['/contact', '/projects', '/services']);
	});

	it('every link has a non-empty English label', () => {
		for (const link of navLinks) {
			expect(link.label.en.trim()).not.toBe('');
		}
	});

});

describe('menuItems', () => {
	it('contains six destinations with client login immediately before Contact', () => {
		expect(menuItems).toHaveLength(6);
		expect(menuItems.map((item) => item.href)).toEqual([
			'/services',
			'/projects',
			'/blog',
			'/about',
			'https://login.yesid.dev',
			'/contact',
		]);
	});

	it('has subtitles for all items', () => {
		for (const item of menuItems) {
			// subtitle is optional on NavLink; static menuItems always carry it
			expect(item.subtitle!.en).toBeTruthy();
		}
	});

});

describe('footerLinks', () => {
	it('is non-empty (3 rows from dev CMS)', () => {
		expect(footerLinks.length).toBeGreaterThan(0);
	});

	it('every link has a non-empty English label and a valid href', () => {
		for (const link of footerLinks) {
			expect(link.label.en.trim()).not.toBe('');
			expect(link.href.startsWith('/')).toBe(true);
		}
	});

});

describe('errorPageContent', () => {
	it('has a heading', () => {
		expect(errorPageContent.heading.en).toBeTruthy();
	});

	it('has a description', () => {
		expect(errorPageContent.description.en).toBeTruthy();
	});

	it('has a non-empty label', () => {

		expect(errorPageContent.label.en.trim()).not.toBe('');
	});

	it('has at least one route suggestion', () => {

		expect(errorPageContent.suggestions.length).toBeGreaterThanOrEqual(1);
		for (const s of errorPageContent.suggestions) {
			expect(s.label.en.trim()).not.toBe('');
			expect(s.href.trim()).not.toBe('');
		}
	});
});
