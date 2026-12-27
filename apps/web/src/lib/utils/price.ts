import type { Locale, ServicePrice } from '#lib/types.ts';

const NBSP = '\u00a0';

/** Whole Canadian dollars: `$1,500` in English, `1 500 $` in French, `$1.500` in Spanish. */
const FORMATTERS: Record<Locale, (amount: number) => string> = {
	en: (amount) => `$${new Intl.NumberFormat('en-CA').format(amount)}`,
	fr: (amount) => `${new Intl.NumberFormat('fr-CA').format(amount).replace(/\s/g, NBSP)}${NBSP}$`,
	es: (amount) => `$${new Intl.NumberFormat('es-CO').format(amount)}`,
};

/** What the client gets: the editor writes one short point a line. */
export function pricePoints(details: string): string[] {
	return details
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
}

/** Splits a text whose links are written `[Shopify](https://...)` into plain parts and links. */
export function linkParts(text: string): { text: string; href?: string }[] {
	// The groups stay in the result: words, label, address, words, label, address, words.
	const pieces = text.split(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/);
	return pieces.flatMap((piece, i) => {
		if (i % 3 === 0) return piece ? [{ text: piece }] : [];
		return i % 3 === 1 ? [{ text: piece, href: pieces[i + 1]! }] : [];
	});
}

/** The figure and the words around it, so a narrow row can set the words smaller. */
export function priceParts(
	price: Pick<ServicePrice, 'amount' | 'starting' | 'monthly'>,
	locale: Locale,
	labels: {
		/** Contains `{price}`, such as `From {price}`. */
		fromPrice: string;
		/** Contains `{price}`, such as `{price} a month`. */
		monthlyPrice: string;
	},
): { before: string; figure: string; after: string } {
	const [fromBefore = '', fromAfter = ''] = price.starting ? labels.fromPrice.split('{price}') : [];
	const [monthBefore = '', monthAfter = ''] = price.monthly ? labels.monthlyPrice.split('{price}') : [];
	return {
		before: fromBefore + monthBefore,
		figure: FORMATTERS[locale](price.amount),
		after: monthAfter + fromAfter,
	};
}
