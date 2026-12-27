import { describe, expect, it } from 'vitest';
import { linkParts, priceParts, pricePoints } from './price.ts';

const labels = { fromPrice: 'From {price}', monthlyPrice: '{price} a month' };
const website = { amount: 1500, starting: false, monthly: false };

describe('pricePoints', () => {
	it('reads one point a line and skips the empty ones', () => {
		expect(pricePoints('Three languages\r\n\n No monthly fee \n')).toEqual(['Three languages', 'No monthly fee']);
	});
});

describe('linkParts', () => {
	it('turns a written link into a link and leaves the words around it', () => {
		expect(linkParts('Pay [Shopify](https://www.shopify.com/ca/pricing), $49 a month.')).toEqual([
			{ text: 'Pay ' },
			{ text: 'Shopify', href: 'https://www.shopify.com/ca/pricing' },
			{ text: ', $49 a month.' },
		]);
	});

	it('links only to https addresses', () => {
		for (const text of ['[here](javascript:alert(1))', '[here](https:not a link)']) expect(linkParts(text)).toEqual([{ text }]);
	});
});

describe('priceParts', () => {
	it('writes whole dollars the way each language does', () => {
		expect(priceParts(website, 'en', labels)).toEqual({ before: '', figure: '$1,500', after: '' });
		expect(priceParts(website, 'fr', labels).figure).toBe('1\u00a0500\u00a0$');
		expect(priceParts(website, 'es', labels).figure).toBe('$1.500');
	});

	it('keeps the starting word and the month around the figure', () => {
		expect(priceParts({ amount: 79, starting: false, monthly: true }, 'en', labels)).toEqual({
			before: '',
			figure: '$79',
			after: ' a month',
		});
		expect(priceParts({ amount: 3000, starting: true, monthly: false }, 'en', labels)).toEqual({
			before: 'From ',
			figure: '$3,000',
			after: '',
		});
	});
});
