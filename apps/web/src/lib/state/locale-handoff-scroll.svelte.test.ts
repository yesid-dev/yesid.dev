// Instant scroll restoration jumps directly via native window.scrollTo.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { instantScrollTo } from './locale-handoff.svelte';

describe('slice-34.4 instantScrollTo (foundation default restore)', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it('scrolls natively to y without easing', () => {
		const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

		instantScrollTo(880);

		expect(spy).toHaveBeenCalledWith(0, 880);
	});
});
