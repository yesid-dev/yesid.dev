import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import Table from './Table.svelte';

describe('authored table row headings', () => {
	it.each([true, false])('exposes native row headers with column headings %s', withHeadings => {
		const { container } = render(Table, {
			data: {
				withHeadings,
				withRowHeadings: true,
				content: [['Project', 'Choice'], ['<b>Site</b>', 'Static']],
			},
		});
		expect(screen.getByRole('rowheader', { name: 'Site' })).toHaveAttribute('scope', 'row');
		expect(screen.getByRole('cell', { name: 'Static' })).toBeInTheDocument();
		expect(container.querySelectorAll('thead th[scope="col"]')).toHaveLength(withHeadings ? 2 : 0);
		expect(screen.getByRole('region')).toHaveAttribute('tabindex', '0');
	});

	it.each([undefined, false])('keeps first-column data cells when the option is %s', withRowHeadings => {
		render(Table, { data: { withHeadings: true, withRowHeadings, content: [['Project'], ['Site']] } });
		expect(screen.queryByRole('rowheader')).toBeNull();
		expect(screen.getByRole('cell', { name: 'Site' })).toBeInTheDocument();
	});

	it('renders plain escaped text without raw HTML when preparedRows is omitted', () => {
		const { container } = render(Table, {
			data: {
				withHeadings: false,
				withRowHeadings: true,
				content: [['<b onclick="bad()">Safe</b><script>bad()</script>', 'Value']],
			},
		});
		expect(container.querySelector('script, [onclick], b')).toBeNull();
		expect(screen.getByRole('rowheader')).toHaveAttribute('scope', 'row');
	});

	it('renders pre-sanitized HTML and standalone-link class when preparedRows is passed', () => {
		const { container } = render(Table, {
			data: {
				withHeadings: false,
				withRowHeadings: true,
				content: [['<b>Safe</b>', '<a href="https://example.com">Docs</a>']],
			},
			preparedRows: [
				[
					{ html: '<b>Safe</b>', standalone: false },
					{ html: '<a href="https://example.com">Docs</a>', standalone: true },
				],
			],
		});
		expect(screen.getByRole('rowheader', { name: 'Safe' })).toHaveAttribute('scope', 'row');
		expect(container.querySelector('th b')).toHaveTextContent('Safe');
		expect(container.querySelector('td.standalone-link a')).toHaveAttribute('href', 'https://example.com');
	});
});
