// Every page uses validated build-time content; unknown detail rows still resolve to 404.
import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { catalog as defaultCatalog, type ContentCatalog } from '#lib/catalog/index.ts';
import { resolvePageSeo } from '#lib/seo/resolve.ts';
import { localeFromParams, stripLocaleSegment, delocalizePath } from '#lib/utils/locale-routing.ts';
import { orderServices } from '#lib/utils/station.ts';
import { clientFaviconUrl } from '#lib/navigation/menu.ts';

export const prerender = true;

export const load = (({ route, params, url }, content: ContentCatalog = defaultCatalog) => {
	const routeId = stripLocaleSegment(route.id ?? '/__error');
	const locale = localeFromParams(params, url.pathname);
	if (route.id !== null) {
		if (!content.isPathPublished(delocalizePath(url.pathname)) || !content.isLocaleAvailable(locale)) {
			error(404, 'Not found');
		}
		const { slug = '', id = '' } = params;
		if (routeId === '/projects/[slug]' && !content.projects.find(slug, locale)) error(404, 'Project not found');
		if (routeId === '/services/[id]' && !content.services.find(id, locale)) error(404, 'Service not found');
		if (routeId === '/blog/[slug]' && !content.blog.find(slug, locale)) error(404, 'Post not found');
		if (routeId === '/legal/[slug]' && !content.legal.find(slug, locale)) error(404, 'Legal page not found');
	}
	const footerServices = orderServices(content.services.available(locale)).map((service) => ({
		href: `/services/${service.id}`,
		label: service.title,
		iconKey: service.svg || undefined,
		priority: 1 as const,
	}));
	const availableProjects = [...content.projects.available(locale)].sort(
		(a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)),
	);
	const menuClientProjects = availableProjects
		.filter((project) => project.kind === 'client')
		.map((project) => ({
			href: `/projects/${project.slug}`,
			label: project.title,
			iconSrc: clientFaviconUrl(project.liveUrl),
			priority: 1 as const,
		}));
	const menuOwnProjects = availableProjects
		.filter((project) => project.kind !== 'client')
		.map((project) => ({
			href: `/projects/${project.slug}`,
			label: project.title,
			iconKey: 'own-project',
			priority: 1 as const,
		}));
	return {
		headerLinks: content.nav.byPlacement('header'),
		footerLinks: content.nav.byPlacement('footer'),
		footerServices,
		menuClientProjects,
		menuOwnProjects,
		menuItems: content.nav.byPlacement('menu'),
		errorPage: content.content.errorPage(),
		locale,
		seo: resolvePageSeo(routeId, locale, params as Record<string, string>, { catalog: content }),
		themeColor: content.meta.siteSeoDefaults().themeColor,
	};
}) satisfies LayoutServerLoad;
