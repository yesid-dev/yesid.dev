import type { Action } from 'svelte/action';

/** Aligns card rows when multiple cards fit across the container.
 * Single-column layouts keep their natural heights. */
export const equalizeRows: Action<HTMLElement, readonly string[]> = (node, initial) => {
	let selectors = initial;
	let frame = 0;
	let width = -1;

	const run = () => {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() => {
			const firstCard = node.firstElementChild;
			const multipleColumns = firstCard !== null
				&& firstCard.getBoundingClientRect().width * 2 <= node.getBoundingClientRect().width + 1;

			// Batch clear -> read -> write across all selectors so multiple rows trigger at most one layout pass.
			const groups = selectors.map((selector) => [...node.querySelectorAll<HTMLElement>(selector)]);
			for (const rows of groups) {
				for (const row of rows) {
					if (row.style.minHeight) row.style.minHeight = '';
				}
			}
			if (!multipleColumns) return;

			const heights = groups.map((rows) =>
				Math.max(0, ...rows.map((row) => row.getBoundingClientRect().height)),
			);
			for (let i = 0; i < groups.length; i++) {
				const tallest = heights[i];
				if (tallest <= 0) continue;
				const value = `${tallest}px`;
				for (const row of groups[i]) row.style.minHeight = value;
			}
		});
	};

	const resize = new ResizeObserver(([entry]) => {
		if (entry && entry.contentRect.width !== width) {
			width = entry.contentRect.width;
			run();
		}
	});
	const cards = new MutationObserver(run);
	resize.observe(node);
	cards.observe(node, { childList: true });
	document.fonts?.ready.then(run);
	run();

	return {
		update(next) {
			selectors = next;
			run();
		},
		destroy() {
			cancelAnimationFrame(frame);
			resize.disconnect();
			cards.disconnect();
		},
	};
};
