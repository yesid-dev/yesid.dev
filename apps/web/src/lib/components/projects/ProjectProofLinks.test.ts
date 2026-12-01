import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { projectFactory } from '../../../tests/factories';
import { siteLabels } from '#lib/content/site-labels.ts';
import { AVAILABLE_LOCALES } from '#lib/utils/locale.ts';

const analyticsMocks = vi.hoisted(() => ({
	trackAnalyticsEvent: vi.fn(),
}));

vi.mock('#lib/analytics/client.ts', () => analyticsMocks);

import ProjectProofLinks from './ProjectProofLinks.svelte';

beforeEach(() => {
	analyticsMocks.trackAnalyticsEvent.mockClear();
});

it.each(AVAILABLE_LOCALES)('keeps private repositories non-links beside a live link in %s', (locale) => {
	const project = projectFactory.build({
		repoUrl: 'https://github.com/example/private', repoPrivate: true,
		liveUrl: 'https://example.com/live',
	});
	const { container } = render(ProjectProofLinks, {
		props: { project },
		context: new Map([[Symbol.for('@yesid/ui/locale'), () => locale]]),
	});
	expect(screen.queryByRole('link', { name: siteLabels.projectsChrome.detail.glance.githubLabel[locale]! })).not.toBeInTheDocument();
	const privateState = screen.getByTestId('project-repo-private');
	expect(privateState).toHaveTextContent(siteLabels.projectsChrome.detail.glance.repoPrivateLabel[locale]!);
	expect(privateState.closest('a')).toBeNull();
	expect([...container.querySelectorAll('a')].map(link => link.getAttribute('href'))).not.toContain(project.repoUrl);
	expect(screen.getByRole('link', { name: siteLabels.projectsChrome.detail.glance.liveSiteLabel[locale]! })).toHaveAttribute('href', project.liveUrl);
});

async function clickWithoutNavigating(link: Element): Promise<void> {
	const preventNavigation = (event: Event) => event.preventDefault();
	link.addEventListener('click', preventNavigation);
	try {
		await fireEvent.click(link);
	} finally {
		link.removeEventListener('click', preventNavigation);
	}
}

describe('ProjectLinksCard high-intent analytics', () => {
	it('tracks one project proof event for the live-site link', async () => {
		const project = projectFactory.build({
			liveUrl: 'https://example.com/demo',
		});
		const { container } = render(ProjectProofLinks, {
			props: { project },
		});
		const link = container.querySelector(
			'a[href="https://example.com/demo"]',
		);
		expect(link).not.toBeNull();

		await clickWithoutNavigating(link!);

		expect(analyticsMocks.trackAnalyticsEvent.mock.calls).toEqual([
			['project_proof_click', { link: 'live' }],
		]);
	});

	it('tracks one project proof event for a public repository link', async () => {
		const project = projectFactory.build({
			repoUrl: 'https://github.com/yesid-dev/public-project',
			repoPrivate: false,
		});
		const { container } = render(ProjectProofLinks, {
			props: { project },
		});
		const link = container.querySelector(
			'a[href="https://github.com/yesid-dev/public-project"]',
		);
		expect(link).not.toBeNull();

		await clickWithoutNavigating(link!);

		expect(analyticsMocks.trackAnalyticsEvent.mock.calls).toEqual([
			['project_proof_click', { link: 'repo' }],
		]);
	});

	it('keeps a private repository non-clickable and untracked', async () => {
		const project = projectFactory.build({
			repoUrl: 'https://github.com/yesid-dev/private-project',
			repoPrivate: true,
		});
		const { container } = render(ProjectProofLinks, {
			props: { project },
		});

		expect(
			container.querySelector(
				'a[href="https://github.com/yesid-dev/private-project"]',
			),
		).toBeNull();
		await fireEvent.click(screen.getByTestId('project-repo-private'));
		expect(analyticsMocks.trackAnalyticsEvent).not.toHaveBeenCalled();
	});

	it.each(['not a url', 'mailto:contact@yesid.dev'])(
		'does not track an invalid rendered proof URL %s',
		async (liveUrl) => {
			const project = projectFactory.build({ liveUrl });
			const { container } = render(ProjectProofLinks, {
				props: { project },
			});
			const link = container.querySelector(`a[href="${liveUrl}"]`);
			expect(link).not.toBeNull();

			await clickWithoutNavigating(link!);
			expect(analyticsMocks.trackAnalyticsEvent).not.toHaveBeenCalled();
		},
	);

	it('renders no links card when the project has no proof links', () => {
		const project = projectFactory.build({
			liveUrl: undefined,
			repoUrl: undefined,
			repoPrivate: false,
		});
		render(ProjectProofLinks, {
			props: { project },
		});

		expect(screen.queryByTestId('project-links-card')).toBeNull();
		expect(analyticsMocks.trackAnalyticsEvent).not.toHaveBeenCalled();
	});
});

describe('ProjectLinksCard documentation link', () => {
	it.each([undefined, 'https://example.com/demo'])('keeps WIP status outside the proof list with liveUrl=%s', (liveUrl) => {
		const project = projectFactory.build({ status: 'wip', liveUrl, repoUrl: undefined, docsUrl: undefined, repoPrivate: false });
		const { container } = render(ProjectProofLinks, { props: { project } });
		const status = screen.getByText('Work in progress');
		expect(status.closest('ul')).toBeNull();
		expect(container.querySelectorAll('ul')).toHaveLength(liveUrl ? 1 : 0);
	});

	it('renders and tracks the published Documentation link beside the other links', async () => {
		const project = projectFactory.build({
			repoUrl: 'https://github.com/yesid-dev/public-project',
			docsUrl: 'https://yesid-dev.notion.site/wiki',
		});
		render(ProjectProofLinks, { props: { project } });
		const link = screen.getByTestId('project-docs-link');
		expect(link).toHaveAttribute('href', 'https://yesid-dev.notion.site/wiki');
		expect(link).toHaveAttribute('target', '_blank');
		expect(link).toHaveTextContent('Documentation');
		await clickWithoutNavigating(link);
		expect(analyticsMocks.trackAnalyticsEvent.mock.calls).toEqual([
			['project_proof_click', { link: 'docs' }],
		]);
	});

	it('shows the links card for a project that only has documentation', () => {
		const project = projectFactory.build({ docsUrl: 'https://yesid-dev.notion.site/wiki', liveUrl: undefined, repoUrl: undefined, repoPrivate: false });
		render(ProjectProofLinks, { props: { project } });
		expect(screen.getByTestId('project-links-card')).toBeInTheDocument();
	});
});
