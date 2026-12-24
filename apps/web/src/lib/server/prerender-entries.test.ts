// Prerender entry builders: locale × slug expansion contract.
//
// These entries are what makes `prerender = true` at the root layout actually
// cover the site: every published locale variant and every content slug must
// appear, and unpublished content (private projects, invisible services) must
// not. Runs against the real generated content modules, the same arrays the
// sitemap builder enumerates, so a content regen that breaks coverage fails
// here first.

import { describe, expect, it } from 'vitest';
import {
	blogEntries,
	localeEntries,
	legalEntries,
	ogBlogRows,
	projectEntries,
	serviceEntries,
} from './prerender-entries';
import { blogPosts } from '#lib/content/blog.ts';
import { projects } from '#lib/content/projects.ts';
import { services } from '#lib/content/services.ts';
import { sitePages } from '#lib/content/site-pages.ts';
import { PREFIX_LOCALES } from '#lib/utils/locale-routing.ts';
import type { BlogPost } from '#lib/types.ts';
import { createContentCatalog } from '#lib/catalog/index.ts';

const LANG_VALUES = ['', ...PREFIX_LOCALES];

describe('prerender-entries', () => {
	it('does not enumerate an archived static page in any locale', () => {
		expect(localeEntries('/about', createContentCatalog({ pages: sitePages.filter((page) => page.path !== '/about') }))).toEqual([]);
		expect(localeEntries('/contact', createContentCatalog({ pages: sitePages }))).toEqual([{ lang: '' }, { lang: 'fr' }, { lang: 'es' }]);
	});

	it('does not enumerate archived listings, detail pages or their OG cards', () => {
		const registry = sitePages.filter((page) => !['/blog', '/projects', '/services'].includes(page.path));
		expect(blogEntries(createContentCatalog({ posts: blogPosts, pages: registry }))).toEqual([]);
		expect(projectEntries(createContentCatalog({ pages: registry }))).toEqual([]);
		expect(serviceEntries(createContentCatalog({ pages: registry }))).toEqual([]);
		expect(ogBlogRows(createContentCatalog({ pages: registry }))).toEqual([]);
		expect(localeEntries('/blog/personal', createContentCatalog({ pages: registry }))).toEqual([{ lang: '' }, { lang: 'fr' }, { lang: 'es' }]);
	});

	it('does not enumerate an archived legal page in any locale', () => {
		const registry = sitePages.filter((page) => page.path !== '/legal/privacy');
		expect(legalEntries(createContentCatalog({ pages: registry })).some((entry) => entry.slug === 'privacy')).toBe(false);
		expect(legalEntries(createContentCatalog({ pages: registry })).some((entry) => entry.slug === 'terms')).toBe(true);
	});

	it('enumerates a service with omitted visibility like the public service loader', () => {
		expect(serviceEntries(createContentCatalog({ pages: sitePages, services: [{ ...services[0]!, id: 'default-visible', visible: undefined }] }))).toEqual([
			{ lang: '', id: 'default-visible' }, { lang: 'fr', id: 'default-visible' }, { lang: 'es', id: 'default-visible' },
		]);
	});
	it('localeEntries yields one entry per published locale, EN unprefixed', () => {
		expect(localeEntries()).toEqual(LANG_VALUES.map((lang) => ({ lang })));
	});

	it('blogEntries yields the exact locale slug for every translated row', () => {
		const entries = blogEntries();
		expect(entries).toHaveLength(blogPosts.length);
		for (const post of blogPosts) {
			const expectedLang = (PREFIX_LOCALES as readonly string[]).includes(post.lang)
				? post.lang
				: '';
			expect(entries).toContainEqual({ lang: expectedLang, slug: post.slug });
		}
	});

	it('blogEntries prerenders only the languages a post is available in', () => {
		const partial = [
			{ translationKey: 'partial-article', slug: 'english-only', lang: 'en' },
			{ translationKey: 'partial-article', slug: 'en-espanol', lang: 'es' },
		] as BlogPost[];

		expect(blogEntries(createContentCatalog({ posts: partial }))).toEqual([
			{ lang: '', slug: 'english-only' },
			{ lang: 'es', slug: 'en-espanol' },
		]);
	});

	it('projectEntries covers every non-private project in every locale', () => {
		const entries = projectEntries();
		const publicProjects = projects.filter((p) => p.status !== 'private');
		expect(entries).toHaveLength(publicProjects.length * LANG_VALUES.length);
		for (const project of publicProjects) {
			for (const lang of LANG_VALUES) {
				expect(entries).toContainEqual({ lang, slug: project.slug });
			}
		}
	});

	it('projectEntries never leaks a private project', () => {
		const privateSlugs = new Set(
			projects.filter((p) => p.status === 'private').map((p) => p.slug),
		);
		for (const entry of projectEntries()) {
			expect(privateSlugs.has(entry.slug)).toBe(false);
		}
	});

	it('projectEntries includes a WIP project while excluding a private project', () => {
		const wip = { ...projects[0]!, slug: 'work-in-progress', status: 'wip' as const };
		const hidden = { ...projects[0]!, slug: 'private-project', status: 'private' as const };

		expect(new Set(projectEntries(createContentCatalog({ projects: [wip, hidden] })).map((entry) => entry.slug))).toEqual(new Set(['work-in-progress']));
	});

	it('serviceEntries covers every visible service in every locale, and only those', () => {
		const entries = serviceEntries();
		const visible = services.filter((s) => s.visible !== false);
		expect(entries).toHaveLength(visible.length * LANG_VALUES.length);
		const hiddenIds = new Set(services.filter((s) => s.visible === false).map((s) => s.id));
		for (const entry of entries) {
			expect(hiddenIds.has(entry.id)).toBe(false);
		}
	});
});
