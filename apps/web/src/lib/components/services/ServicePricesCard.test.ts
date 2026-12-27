import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/svelte';
import type { ServicePrice } from '#lib/types.ts';
import { projectFactory, serviceFactory } from '../../../tests/factories';
import ServiceCard from './ServiceCard.svelte';
import ServiceDetailPage from './ServiceDetailPage.svelte';
import ServicePricesCard from './ServicePricesCard.svelte';
import ServiceStackPanel from './ServiceStackPanel.svelte';

afterEach(() => cleanup());

const text = (en: string) => ({ en });
const price = (over: Partial<ServicePrice> & Pick<ServicePrice, 'key'>): ServicePrice => ({
	amount: 900,
	extra: false,
	starting: false,
	monthly: false,
	label: text(over.key),
	details: text('What the client gets.'),
	...over,
});

const prices = [
	price({ key: 'website', amount: 1500, details: text('All your pages\nThree languages'), notIncluded: text('A domain name.') }),
	price({ key: 'problem', amount: 150 }),
	price({ key: 'care', amount: 79, extra: true, monthly: true }),
];

describe('service prices', () => {
	it('puts the prices card first in the rail, above the related projects', () => {
		const { container } = render(ServiceStackPanel, {
			variant: 'desktop',
			prices,
			stack: [],
			relatedProjects: [projectFactory.build({ slug: 'one', title: text('One') })],
			locale: 'en',
			stackLabel: 'Stack',
			relatedProjectsHeading: 'Related projects',
			relatedProjectsAria: 'Related projects',
			seeAllProjectsLabel: 'See all projects',
		});

		const [first, second] = [...container.children];
		expect(first).toContainElement(screen.getByTestId('price-website'));
		expect(second).toHaveTextContent('Related projects');
		const website = screen.getByTestId('price-website');
		expect(website.querySelector('summary')?.textContent).toContain('$1,500');
		expect(within(website).getAllByRole('listitem', { hidden: true }).map((point) => point.textContent?.trim())).toEqual([
			'All your pages',
			'Three languages',
		]);
		expect(website.textContent).toContain('A domain name.');
		const monthly = screen.getByTestId('price-care').querySelector('summary')?.textContent?.replace(/\s+/g, ' ').trim();
		expect(monthly).toBe('care $79 a month');
	});

	it('closes the card with a link to the contact page in the reader language', () => {
		render(ServiceStackPanel, {
			variant: 'desktop',
			prices,
			stack: [],
			relatedProjects: [],
			locale: 'fr',
			stackLabel: 'Stack',
			relatedProjectsHeading: 'Projets',
			relatedProjectsAria: 'Projets',
			seeAllProjectsLabel: 'Tous',
		});
		expect(screen.getByRole('link').getAttribute('href')).toBe('/fr/contact');
	});

	it('starts closed when there are prices to compare, and open when there is only one', () => {
		const { unmount } = render(ServicePricesCard, { prices, locale: 'en' });
		expect(screen.getByTestId('price-website')).not.toHaveAttribute('open');
		unmount();
		render(ServicePricesCard, { prices: [price({ key: 'check-up' })], locale: 'en' });
		expect(screen.getByTestId('price-check-up')).toHaveAttribute('open');
	});

	it('follows "Is this you?" on the page, for phones and tablets', () => {
		const section = (title: string) => ({ title: text(title), content: text('Words.') });
		const { container } = render(ServiceDetailPage, {
			service: serviceFactory.build({
				id: 'web-development',
				prices,
				valueProposition: text('One. Two.'),
				sections: [section('Is this you?'), section('My approach')],
			}),
			services: [],
			relatedProjects: [],
			serviceSvgContents: {},
		});
		const story = [...container.querySelector('.sections.article-body')!.children];
		const fit = story.findIndex((card) => card.textContent?.includes('Is this you?'));
		expect(story[fit + 1]?.querySelector('[data-testid="price-website"]')).not.toBeNull();
	});

	it('says what the client pays other companies, with a link to their page', () => {
		const store = price({ key: 'store', paidToOthers: text('[Shopify](https://www.shopify.com/ca/pricing), about $49 a month.') });
		render(ServicePricesCard, { prices: [store], locale: 'en' });
		const line = within(screen.getByTestId('price-store')).getByText(/about \$49 a month/);
		expect(line.textContent?.replace(/\s+/g, ' ').trim()).toBe('Paid to other companies, who set their own prices: Shopify (opens in a new tab), about $49 a month.');
		expect(within(line).getByRole('link', { name: /^Shopify/ })).toHaveAttribute('href', 'https://www.shopify.com/ca/pricing');
	});

	it('lists extras alone without an empty list above them', () => {
		const { container } = render(ServicePricesCard, { prices: [prices[2]!, { ...prices[2]!, key: 'more' }], locale: 'en' });
		expect(container.querySelectorAll('.price-rows')).toHaveLength(1);
	});

	it('names the first three options with their prices on a service card, extras left out', () => {
		const more = [
			...prices,
			price({ key: 'store', amount: 2500, starting: true }),
			price({ key: 'logo', amount: 450 }),
		];
		render(ServiceCard, {
			service: serviceFactory.build({ id: 'web-development', prices: more }),
			svgContent: '',
			showPrices: true,
		});
		const items = within(screen.getByTestId('service-prices')).getAllByRole('listitem');
		expect(items.map((item) => item.textContent)).toEqual(['website $1,500', 'problem $150', 'store from $2,500']);
	});

	it('keeps the line off cards that do not ask for it', () => {
		render(ServiceCard, { service: serviceFactory.build({ id: 'web-development', prices }), svgContent: '' });
		expect(screen.queryByTestId('service-prices')).toBeNull();
	});
});
