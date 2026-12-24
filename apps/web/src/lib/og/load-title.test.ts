import { describe, expect, it } from 'vitest';
import { projects } from '#lib/content/projects.ts';
import { blogPosts } from '#lib/content/blog.ts';
import { createContentCatalog, type CatalogSource } from '#lib/catalog/index.ts';
import type { Locale } from '#lib/types.ts';
import { loadOgCard as load, type OgType } from './load-title';

const loadOgCard = (type: OgType, slug: string, locale: Locale, source: CatalogSource) =>
	load(type, slug, locale, createContentCatalog(source));

const project = {
	...projects[0]!,
	slug: 'fixture-project',
	title: { en: 'English project', fr: 'Projet français' },
	oneLiner: {
		en: 'A CMS summary long enough for the search description.',
		fr: 'Une ligne du CMS assez longue pour la description de recherche.',
	},
};
const post = { ...blogPosts[0]!, slug: 'fixture-post', title: 'Article français', lang: 'fr' as const };

describe('OG titles from catalog fixtures', () => {
	it('uses the native language carried by a blog slug', () => {
		expect(loadOgCard('blog', post.slug, 'en', { posts: [post] })).toEqual({
			eyebrow: 'BLOG',
			title: 'Article français',
			cta: 'Lire l’article',
			ctaTone: 'action',
		});
	});
	it('has no card for unknown posts and projects', () => {
		expect(loadOgCard('blog', 'missing', 'en', { posts: [] })).toBeUndefined();
		expect(loadOgCard('project', 'missing', 'en', { projects: [] })).toBeUndefined();
	});
	it('localizes project titles and eyebrows', () => {
		expect(loadOgCard('project', project.slug, 'fr', { projects: [project] })).toEqual({
			eyebrow: 'PROJET',
			title: 'Projet français',
			subtitle: project.oneLiner.fr,
			fullSubtitle: true,
			cta: 'Voir l’étude de cas',
			ctaTone: 'action',
		});
	});
	it.each([undefined, '', '   '])('falls back to English for missing French copy %s', (fr) => {
		expect(
			loadOgCard('project', project.slug, 'fr', {
				projects: [{ ...project, title: { en: 'English project', fr } }],
			}),
		).toMatchObject({ eyebrow: 'PROJET', title: 'English project' });
	});
	it('has no card for private or unavailable-locale rows', () => {
		expect(loadOgCard('project', project.slug, 'en', { projects: [{ ...project, status: 'private' }] })).toBeUndefined();
		expect(loadOgCard('project', project.slug, 'fr', { projects: [project], locales: ['en'] })).toBeUndefined();
		expect(loadOgCard('blog', post.slug, 'en', { posts: [post], locales: ['en'] })).toBeUndefined();
	});
	it('keeps wip project cards available without a marker', () => {
		expect(
			loadOgCard('project', project.slug, 'en', { projects: [{ ...project, status: 'wip' }] }),
		).toMatchObject({ eyebrow: 'PROJECT', title: 'English project' });
	});
	it('stops the build for an available entity without a title', () => {
		expect(() => loadOgCard('project', project.slug, 'en', { projects: [{ ...project, title: { en: '' } }] })).toThrow(/missing title/);
		expect(() => loadOgCard('blog', post.slug, 'fr', { posts: [{ ...post, title: '' }] })).toThrow(/missing title/);
		expect(() => loadOgCard('blog', post.slug, 'fr', { posts: [{ ...post, title: '   ' }] })).toThrow(/missing title/);
	});
});
