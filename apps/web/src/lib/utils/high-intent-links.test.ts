import { describe, expect, it } from 'vitest';
import { bookingHref, directContactChannel, isProjectProofHref } from './high-intent-links';

describe('bookingHref', () => {
	it('uses the Calendar contact channel link', () => {
		expect(bookingHref([
			{ icon: 'email', href: 'mailto:contact@yesid.dev' },
			{ icon: 'calendar', href: 'https://cal.com/fixture' },
		])).toBe('https://cal.com/fixture');
	});

	it.each([[[]], [[{ icon: 'calendar', href: '  ' }]]])('falls back to the default booking link for %j', (channels) => {
		expect(bookingHref(channels)).toBe('https://cal.com/yesid-dev');
	});
});

describe('directContactChannel', () => {
	it.each([
		'mailto:contact@yesid.dev',
		'tel:+12025550100',
		'https://wa.me/12025550100',
	])('accepts the approved direct-contact URL %s', (href) => {
		expect(directContactChannel(href)).not.toBeNull();
	});

	it.each([
		'',
		'not a url',
		'mailto:',
		'mailto:contact',
		'tel:',
		'tel:+',
		'https://wa.me/',
		'http://wa.me/12025550100',
		'https://wa.me:8443/12025550100',
		'https://wa.me.evil.example/12025550100',
		'https://github.com/mgkdante',
		'https://www.linkedin.com/in/otaloray/',
		'https://cal.com/yesid-dev',
		'https://example.com/contact',
	])('rejects the ineligible direct-contact URL %s', (href) => {
		expect(directContactChannel(href)).toBeNull();
	});
});

describe('isProjectProofHref', () => {
	it.each([
		'https://yesid.dev',
		'https://github.com/yesid-dev/yesid.dev',
		'http://localhost:4173/demo',
	])('accepts the absolute web proof URL %s', (href) => {
		expect(isProjectProofHref(href)).toBe(true);
	});

	it.each([
		'',
		'not a url',
		'/projects/yesid-dev',
		'mailto:contact@yesid.dev',
		'tel:+12025550100',
		'javascript:alert(1)',
		'https://user:password@example.com/private',
	])('rejects the ineligible project-proof URL %s', (href) => {
		expect(isProjectProofHref(href)).toBe(false);
	});
});

describe('directContactChannel', () => {
	it.each([
		['mailto:contact@yesid.dev', 'email'],
		['tel:+12025550100', 'phone'],
		['https://wa.me/12025550100', 'whatsapp'],
		['https://cal.com/yesid-dev', null],
		['mailto:', null],
	])('maps %s to %s', (href, channel) => {
		expect(directContactChannel(href)).toBe(channel);
	});
});
