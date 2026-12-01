import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import Manifesto from './Manifesto.svelte';
import { manifestoContent } from '#lib/content/site-content.ts';

describe('Manifesto', () => {
	it('hides decorative readouts while keeping service links accessible', () => {
		render(Manifesto, { props: { manifesto: manifestoContent } });
		for (const edge of ['left', 'right', 'top', 'bottom']) {
			expect(screen.getByTestId(`manifesto-edge-${edge}`)).toHaveAttribute('aria-hidden', 'true');
		}
		for (const part of ['prompt', 'platform-badge', 'direction-badge']) {
			expect(screen.getByTestId(`manifesto-${part}`)).toHaveAttribute('aria-hidden', 'true');
		}
		for (const link of screen.getAllByRole('link')) {
			expect(link.closest('[aria-hidden="true"]')).toBeNull();
			expect(link.tabIndex).toBe(0);
		}
	});
	it('renders the manifesto section', () => {
		render(Manifesto, { props: { manifesto: manifestoContent } });
		expect(screen.getByTestId('manifesto-section')).toBeInTheDocument();
	});

	it('renders the terminal prompt from data layer', () => {
		render(Manifesto, { props: { manifesto: manifestoContent } });
		const prompt = screen.getByTestId('manifesto-prompt');
		expect(prompt.textContent).toContain('yesid@mtl');
		expect(prompt.textContent).toContain('cat');
	});

	it('renders the statement text in variable sizes', () => {
		render(Manifesto, { props: { manifesto: manifestoContent } });
		const text = screen.getByTestId('manifesto-text');
		expect(text.textContent).toContain('I BUILD THE');
		expect(text.textContent).toContain('INFRASTRUCTURE');
		expect(text.textContent).toContain('OPERATIONS');
		expect(text.textContent).toContain('RUN ON');
	});

	it('renders left edge decorations from data layer', () => {
		render(Manifesto, { props: { manifesto: manifestoContent } });
		const edge = screen.getByTestId('manifesto-edge-left');
		expect(edge.textContent).toContain('SEC');
		expect(edge.textContent).toContain('MANIFESTO');
		expect(edge.textContent).toContain('MTL');
	});

	it('renders right edge with easter egg locations and derives the compact route without status', () => {
		const custom = structuredClone(manifestoContent);
		custom.edgeRight.src = { en: 'SRC Alpha, QC', fr: 'SRC Alpha, QC', es: 'SRC Alpha, QC' };
		custom.edgeRight.via = { en: 'VIA Beta, QC', fr: 'VIA Beta, QC', es: 'VIA Beta, QC' };
		custom.edgeRight.dst = { en: 'DST Gamma, QC', fr: 'DST Gamma, QC', es: 'DST Gamma, QC' };
		custom.edgeRight.node = { en: 'NODE Delta', fr: 'NODE Delta', es: 'NODE Delta' };
		render(Manifesto, { props: { manifesto: custom } });
		const edge = screen.getByTestId('manifesto-edge-right');
		expect(edge).toHaveAttribute('aria-hidden', 'true');
		expect(screen.getByTestId('manifesto-edge-route')).toHaveTextContent('Alpha · Beta · Gamma · Delta');
		expect(edge).not.toHaveTextContent('STATUS');
	});

	it('renders right edge default locations from data layer', () => {
		render(Manifesto, { props: { manifesto: manifestoContent } });
		const edge = screen.getByTestId('manifesto-edge-right');
		expect(edge.textContent).toContain('Sherbrooke');
		expect(edge.textContent).toContain('Lennoxville');
		expect(edge.textContent).toContain('Montréal');
	});

	it('renders bottom status bar', () => {
		render(Manifesto, { props: { manifesto: manifestoContent } });
		const bar = screen.getByTestId('manifesto-edge-bottom');
		expect(bar.textContent).toContain('CONNECTED');
		expect(bar.textContent).toContain('LIGNE ORANGE');
	});

	it('renders transit elements', () => {
		render(Manifesto, { props: { manifesto: manifestoContent } });
		expect(screen.queryByTestId('manifesto-arrival')).not.toBeInTheDocument();
		expect(screen.getByTestId('manifesto-platform-badge')).toBeInTheDocument();
		expect(screen.getByTestId('manifesto-direction-badge')).toBeInTheDocument();
	});

	it('renders measurement ticks', () => {
		render(Manifesto, { props: { manifesto: manifestoContent } });
		const ticks = screen.getByTestId('manifesto-edge-top');
		expect(ticks).toBeInTheDocument();
		expect(ticks.textContent).toContain('0');
		expect(ticks.textContent).toContain('80');
	});
	it('omits the decorative flow lines and animation control', () => {
		const { container } = render(Manifesto, { props: { manifesto: manifestoContent } });
		expect(container.querySelectorAll('.manifesto__flow-line, .manifesto__flow-line-v')).toHaveLength(0);
		expect(screen.queryByRole('button', { name: 'Pause animation' })).not.toBeInTheDocument();
	});

});
