// Every page uses validated build-time content; unknown detail rows still resolve to 404.
import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { catalog as defaultCatalog, type ContentCatalog } from '#lib/catalog/index.ts';
import { resolvePageSeo } from '#lib/adapters/page-seo.ts';
import { localeFromParams, stripLocaleSegment, delocalizePath } from '#lib/utils/locale-routing.ts';
import { orderServices } from '#lib/utils/station.ts';
import { clientFaviconUrl } from '#lib/navigation/menu-groups.ts';

export const prerender = true;

export const load = (async ({ route, params, url }, content: ContentCatalog = defaultCatalog) => {
	const routeId = stripLocaleSegment(route.id ?? '/__error');
	const locale = localeFromParams(params, url.pathname);
	if (route.id !== null) {
		if (!content.isPathPublished(delocalizePath(url.pathname)) || !content.isLocaleAvailable(locale)) error(404, 'Not found');
		if (routeId === '/projects/[slug]') {
			const project = content.projects.bySlug(params.slug ?? '');
			if (!project || !content.isAvailable({ kind: 'project', entity: project }, locale)) error(404, 'Project not found');
		}
		if (routeId === '/services/[id]') {
			const service = content.services.byId(params.id ?? '');
			if (!service || !content.isAvailable({ kind: 'service', entity: service }, locale)) error(404, 'Service not found');
		}
		if (routeId === '/blog/[slug]') {
			const post = content.blog.bySlug(params.slug ?? '');
			if (!post || !content.isAvailable({ kind: 'post', entity: post }, locale)) error(404, 'Post not found');
		}
		if (routeId === '/legal/[slug]' && !content.legal.bySlug(params.slug ?? '')) error(404, 'Legal page not found');
	}
	const footerServices = orderServices(content.services.available(locale)).map((service) => ({
		href: `/services/${service.id}`,
		label: service.title,
		iconSrc: service.svg ? `/svg/services/${service.svg}` : undefined,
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
			iconSrc: '/favicon.svg',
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
		morphShapes: content.content.morphShapes(),
		locale,
		seo: await resolvePageSeo(routeId, locale, params as Record<string, string>, { catalog: content }),
		themeColor: content.meta.siteSeoDefaults().themeColor,
	};
}) satisfies LayoutServerLoad;
