import { describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/svelte';
import { projects } from '#lib/content/projects.ts';
import ProjectCard from './ProjectCard.svelte';
import ProjectDetailPage from './ProjectDetailPage.svelte';

describe('wip project labels', () => {
	it.each([
		['en', 'Work in progress'],
		['fr', 'Travail en cours'],
		['es', 'Trabajo en curso'],
	] as const)('labels the project card and detail page in %s, even without proof links', (locale, label) => {
		const project = {
			...projects[0]!,
			status: 'wip' as const,
			liveUrl: undefined,
			repoUrl: undefined,
			docsUrl: undefined,
			repoPrivate: false,
			image: undefined,
			sections: [],
		};
		const context = new Map([[Symbol.for('@yesid/ui/locale'), () => locale]]);

		const card = render(ProjectCard, { props: { project }, context });
		expect(card.getByText(label)).toBeVisible();
		cleanup();

		const detail = render(ProjectDetailPage, {
			props: { project, services: [], serviceSvgContents: {} },
			context,
		});
		expect(detail.getByText(label)).toBeVisible();
	});

	it('does not label a public project as in progress', () => {
		const { queryByText } = render(ProjectCard, { project: { ...projects[0]!, status: 'public' } });
		expect(queryByText('Work in progress')).toBeNull();
	});
});
