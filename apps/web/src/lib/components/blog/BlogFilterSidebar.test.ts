import { render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import BlogFilterSidebar from './BlogFilterSidebar.svelte';

describe('BlogFilterSidebar', () => {
	it('renders no date range filter inputs', () => {
		const { container } = render(BlogFilterSidebar, { props: {
			tags: ['sql'], activeTag: null, onTagSelect: vi.fn(),
		} });
		expect(screen.queryByRole('button', { name: /date range/i })).toBeNull();
		expect(container.querySelector('input[type="date"]')).toBeNull();
	});

	it('has no one-choice Language filter', () => {
		render(BlogFilterSidebar, { props: {
			tags: ['sql'], activeTag: null, onTagSelect: vi.fn(),
		} });
		expect(screen.queryByText(/^(Language|Langue|Idioma)$/i)).toBeNull();
	});

	it('opens the Tags filter by default and marks a chosen tag active through the kit FilterGroup', () => {
		const { container } = render(BlogFilterSidebar, { props: {
			tags: ['sql'], activeTag: 'sql', onTagSelect: vi.fn(),
		} });
		const tagsToggle = screen.getByRole('button', { name: /tags/i });
		expect(tagsToggle).toHaveAttribute('aria-expanded', 'true');
		const chosen = container.querySelector('[data-slot="toggle-group-item"][aria-checked="true"]');
		expect(chosen).not.toBeNull();
		expect(chosen?.textContent?.trim()).toBe('sql');
	});
});
