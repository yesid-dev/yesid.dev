import { localeFromParams } from '#lib/utils/locale-routing.ts';
import { catalog } from '#lib/catalog/index.ts';
import { bookingHref } from '#lib/utils/high-intent-links.ts';
import { localeEntries } from '#lib/server/prerender-entries.ts';
import { keyGlanceFacts } from '#lib/utils/glance-facts.ts';
import { HOME_CARD_KEY_FACTS } from '#lib/components/home/home-card-facts.ts';

export const entries = localeEntries;

export function load({ params = {} }: { params?: { lang?: string } }) {
	const locale = localeFromParams(params);
	const services = catalog.services.available(locale);
	const featuredProjects = catalog.projects.featured(locale);
	const contactPage = catalog.content.contactPage();

	// Home cards show three key "At a glance" facts; summaries omit the case study body.
	const featuredFacts = Object.fromEntries(
		featuredProjects.map((project) => {
			const description = catalog.projects.find(project.slug, locale)?.description;
			return [
				project.slug,
				description ? keyGlanceFacts(description, locale, HOME_CARD_KEY_FACTS[project.slug]) : [],
			];
		}),
	);

	return {
		featuredFacts,
		metroSvg: catalog.content.metroSvg(),
		hero: catalog.content.hero(),
		heroAnim: catalog.content.heroAnim(),
		manifesto: catalog.content.manifesto(),
		proofReel: catalog.content.proofReel(),
		servicesGrid: catalog.content.servicesGrid(),
		about: catalog.content.about(),
		closer: catalog.content.closer(),
		initialHeroData: catalog.content.initialHeroData(),
		services,
		siteMeta: catalog.meta.site(),
		bookingHref: bookingHref(contactPage.socials),
		featuredProjects,
		serviceSvgContents: catalog.services.svgContents(services),
	};
}
