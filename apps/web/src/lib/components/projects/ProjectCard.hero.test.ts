import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/svelte';
import ProjectCard from './ProjectCard.svelte';
import { projectFactory } from '../../../tests/factories';
import { theme } from '@yesid/ui/state';

vi.mock('#lib/directus/assets.ts', () => ({
	asset: (id: string, preset?: string) => `/test-assets/${id}${preset ? `?key=${preset}` : ''}`,
	buildSrcSet: () => '',
	assetImage: (id: string, preset?: string) => ({
		src: `/test-assets/${id}${preset ? `?key=${preset}` : ''}`,
	}),
}));

describe('ProjectCard hero media', () => {
	afterEach(() => {
		theme.set('dark');
	});

	it('renders split primary and secondary hero images in light mode when both are present', () => {
		theme.set('light');
		const project = projectFactory.build({
			image: 'desktop-dark-uuid',
			imageLight: 'desktop-light-uuid',
			imageSecondary: 'mobile-dark-uuid',
			imageSecondaryLight: 'mobile-light-uuid',
		} as Partial<ReturnType<typeof projectFactory.build>>);

		const { container } = render(ProjectCard, {
			props: { project, serviceSvgContents: {} },
		});

		const preview = container.querySelector('[data-testid="project-hero-preview"]');
		const images = container.querySelectorAll('[data-testid="project-hero-preview-image"]');

		expect(preview).toBeTruthy();
		expect(preview?.getAttribute('data-split')).toBe('true');
		expect(preview?.getAttribute('data-layout')).toBe('desktop-mobile');
		expect(images).toHaveLength(2);
		expect(images[0]?.getAttribute('src')).toBe('/test-assets/desktop-light-uuid?key=card-600');
		expect(images[1]?.getAttribute('src')).toBe('/test-assets/mobile-light-uuid?key=card-600');
		expect(images[0]).not.toHaveClass('group-hover:scale-105');
		expect(images[1]?.getAttribute('alt')).toMatch(/phone view$/);
	});

	it('keeps a single package visual unzoomed when the secondary hero is empty, even with an orphan light secondary', () => {
		theme.set('light');
		const project = projectFactory.build({
			image: 'desktop-dark-uuid',
			imageLight: 'desktop-light-uuid',
			imageSecondary: undefined,
			imageSecondaryLight: 'unused-mobile-light-uuid',
		} as Partial<ReturnType<typeof projectFactory.build>>);

		const { container } = render(ProjectCard, {
			props: { project, serviceSvgContents: {} },
		});

		const preview = container.querySelector('[data-testid="project-hero-preview"]');
		const images = container.querySelectorAll('[data-testid="project-hero-preview-image"]');

		expect(preview).toBeTruthy();
		expect(preview?.getAttribute('data-split')).toBe('false');
		expect(preview?.getAttribute('data-layout')).toBe('single');
		expect(images).toHaveLength(1);
		expect(images[0]?.getAttribute('src')).toBe('/test-assets/desktop-light-uuid?key=card-600');
		expect(images[0]).not.toHaveClass('group-hover:scale-105', 'group-active:scale-105');
	});

	it('reactively swaps hero image variants when the shared theme store changes', async () => {
		theme.set('dark');
		const project = projectFactory.build({
			image: 'desktop-dark-uuid',
			imageLight: 'desktop-light-uuid',
			imageSecondary: 'mobile-dark-uuid',
			imageSecondaryLight: 'mobile-light-uuid',
		} as Partial<ReturnType<typeof projectFactory.build>>);

		const { container } = render(ProjectCard, {
			props: { project, serviceSvgContents: {} },
		});

		const images = container.querySelectorAll('[data-testid="project-hero-preview-image"]');
		expect(images[0]?.getAttribute('src')).toBe('/test-assets/desktop-dark-uuid?key=card-600');

		theme.set('light');
		await waitFor(() => {
			expect(images[0]?.getAttribute('src')).toBe('/test-assets/desktop-light-uuid?key=card-600');
			expect(images[1]?.getAttribute('src')).toBe('/test-assets/mobile-light-uuid?key=card-600');
		});
	});

	it('renders the digital-infrastructure blueprint sheet when the project has no image', () => {
		const project = projectFactory.build();

		const { container } = render(ProjectCard, {
			props: { project, serviceSvgContents: {} },
		});

		expect(container.querySelector('[data-testid="project-hero-preview"]')).toBeNull();
		const media = container.querySelector('[data-testid="project-card-image"]');
		expect(media?.getAttribute('style') ?? '').not.toContain('linear-gradient');
		// Both drawings ship in the DOM; CSS swaps them by viewport.
		expect(screen.getByTestId('project-blueprint-fallback').innerHTML).toContain('DWG DIG-001-A');
		expect(container.querySelectorAll('.blueprint-art')).toHaveLength(2);
	});

	it('lazy-loads hero media by default and uses listing image delivery', () => {
		const project = projectFactory.build({
			image: 'desktop-dark-uuid',
		} as Partial<ReturnType<typeof projectFactory.build>>);

		render(ProjectCard, {
			props: { project, serviceSvgContents: {} },
		});

		expect(screen.getByTestId('project-card')).toBeInTheDocument();
		const img = screen.getByTestId('project-hero-preview-image');
		expect(img).toHaveAttribute('src', '/test-assets/desktop-dark-uuid?key=card-600');
		expect(img).toHaveAttribute(
			'sizes',
			'(min-width: 1280px) 35vw, (min-width: 1024px) 63vw, (min-width: 768px) 90vw, 82vw',
		);
		expect(img.getAttribute('loading')).toBe('lazy');
		expect(img.hasAttribute('fetchpriority')).toBe(false);
	});

	it('applies eager + fetchpriority=high on the LCP first card', () => {
		const project = projectFactory.build({
			image: 'desktop-dark-uuid',
		} as Partial<ReturnType<typeof projectFactory.build>>);

		const { container } = render(ProjectCard, {
			props: { project, serviceSvgContents: {}, eager: true },
		});

		const img = container.querySelector('[data-testid="project-hero-preview-image"]');
		expect(img?.getAttribute('loading')).toBe('eager');
		expect(img?.getAttribute('fetchpriority')).toBe('high');
	});
});
