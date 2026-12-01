import { describe, expect, it } from 'vitest';
import { projects } from '#lib/content/projects.ts';
import { blogPosts } from '#lib/content/blog.ts';
import { loadOgTitle } from './load-title';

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
		expect(loadOgTitle('blog', post.slug, 'en', { posts: [post] })).toEqual({
			eyebrow: 'BLOG',
			title: 'Article français',
			cta: 'Lire l’article',
			ctaTone: 'action',
		});
	});
	it('returns null for unknown posts and projects', () => {
		expect(loadOgTitle('blog', 'missing', 'en', { posts: [] })).toBeNull();
		expect(loadOgTitle('project', 'missing', 'en', { projects: [] })).toBeNull();
	});
	it('localizes project titles and eyebrows', () => {
		expect(loadOgTitle('project', project.slug, 'fr', { projects: [project] })).toEqual({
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
			loadOgTitle('project', project.slug, 'fr', {
				projects: [{ ...project, title: { en: 'English project', fr } }],
			}),
		).toMatchObject({ eyebrow: 'PROJET', title: 'English project' });
	});
	it('returns null for private or unavailable-locale rows', () => {
		expect(loadOgTitle('project', project.slug, 'en', { projects: [{ ...project, status: 'private' }] })).toBeNull();
		expect(loadOgTitle('project', project.slug, 'fr', { projects: [project], locales: ['en'] })).toBeNull();
		expect(loadOgTitle('blog', post.slug, 'en', { posts: [post], locales: ['en'] })).toBeNull();
	});
	it('keeps wip project cards available without a marker', () => {
		expect(
			loadOgTitle('project', project.slug, 'en', { projects: [{ ...project, status: 'wip' }] }),
		).toMatchObject({ eyebrow: 'PROJECT', title: 'English project' });
	});
	it('returns null for empty titles so the endpoint can stop the build', () => {
		expect(loadOgTitle('project', project.slug, 'en', { projects: [{ ...project, title: { en: '' } }] })).toBeNull();
		expect(loadOgTitle('blog', post.slug, 'fr', { posts: [{ ...post, title: '' }] })).toBeNull();
		expect(loadOgTitle('blog', post.slug, 'fr', { posts: [{ ...post, title: '   ' }] })).toBeNull();
	});
});
