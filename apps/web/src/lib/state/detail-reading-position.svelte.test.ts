import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detailReadingPosition } from './detail-reading-position';
import { instantScrollTo } from './locale-handoff.svelte';

vi.mock('./locale-handoff.svelte', () => ({ instantScrollTo: vi.fn(), getNavigationCaptureY: () => undefined }));

function section(top: number, height: number): HTMLElement {
	const el = document.createElement('section');
	el.className = 'reading-section';
	vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() => ({
		top: top - window.scrollY, bottom: top + height - window.scrollY,
		height, width: 600, left: 0, right: 600, x: 0, y: top - window.scrollY, toJSON() {},
	}));
	document.body.append(el);
	return el;
}

describe('detail reading position', () => {
	const context = detailReadingPosition('.reading-section');
	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubGlobal('innerHeight', 800);
		vi.stubGlobal('scrollY', 800);
	});
	afterEach(() => {
		context.dispose();
		document.body.replaceChildren();
		delete document.documentElement.dataset.sectionsChoice;
		vi.unstubAllGlobals();
	});

	it('maps progress through translated sections with different positions and heights', () => {
		section(100, 200);
		section(400, 1200);
		const saved = context.capture(); // reading line is at 1000, halfway through section 2
		document.body.replaceChildren();
		section(100, 400);
		section(600, 1800);
		context.restore(saved);
		expect(instantScrollTo).toHaveBeenCalledWith(1300);
	});

	it('reveals a body reading target before measuring its translated progress without changing the bulk choice', async () => {
		const original = section(400, 1200);
		original.dataset.sectionIndex = '0';
		original.innerHTML = '<div data-slot="collapsible-content">Reading body</div>';
		vi.spyOn(original.firstElementChild!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -320, 600, 1120));
		const saved = context.capture();
		document.body.replaceChildren();
		const translated = section(600, 64);
		translated.dataset.sectionIndex = '0';
		let height = 64;
		vi.spyOn(translated, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 600 - window.scrollY, 600, height));
		const jump = vi.fn(async () => { height = 1800; return true; });
		const restoring = detailReadingPosition('.reading-section', { jump });
		localStorage.setItem('sections-choice', 'collapsed');
		await restoring.restore(saved);
		expect(jump).toHaveBeenCalledWith('section-0', { behavior: 'auto' });
		expect(instantScrollTo).toHaveBeenLastCalledWith(1300);
		expect(localStorage.getItem('sections-choice')).toBe('collapsed');
		restoring.dispose();
		localStorage.removeItem('sections-choice');
	});

	it('uses the offset when translated section counts differ', () => {
		section(400, 1200);
		const saved = context.capture();
		section(1700, 200);
		context.restore(saved);
		expect(instantScrollTo).toHaveBeenCalledWith(800);
	});

	it('restores captured expanded offsets while locale handoff maps progress', async () => {
		document.documentElement.dataset.sectionsChoice = 'expanded';
		const original = section(400, 1200);
		original.innerHTML = '<div data-slot="collapsible-content">Reading body</div>';
		vi.spyOn(original.firstElementChild!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -320, 600, 1120));
		const saved = context.capture();
		document.body.replaceChildren();
		section(600, 1800);
		await context.restoreHistory(saved);
		expect(instantScrollTo).toHaveBeenLastCalledWith(800);
		await context.restore(saved);
		expect(instantScrollTo).toHaveBeenLastCalledWith(1300);
		vi.mocked(instantScrollTo).mockClear();
		document.documentElement.dataset.sectionsChoice = 'collapsed';
		await context.restoreHistory(saved);
		expect(instantScrollTo).toHaveBeenLastCalledWith(1300);
		vi.mocked(instantScrollTo).mockClear();
		document.documentElement.dataset.sectionsChoice = 'expanded';
		await context.restoreHistory({ insideBody: true, bulkExpanded: true, y: NaN });
		expect(instantScrollTo).not.toHaveBeenCalled();
	});

	it('follows late diagram layout, then stops on reader input and disposal', () => {
		let resized = () => {};
		const disconnect = vi.fn();
		vi.stubGlobal('ResizeObserver', class {
			constructor(callback: () => void) { resized = callback; }
			observe() {}
			disconnect = disconnect;
		});
		const el = section(400, 1200);
		context.restore(context.capture());
		expect(instantScrollTo).toHaveBeenLastCalledWith(800);
		vi.mocked(el.getBoundingClientRect).mockReturnValue({
			top: -200, bottom: 1800, height: 2000, width: 600,
			left: 0, right: 600, x: 0, y: -200, toJSON() {},
		});
		resized();
		expect(instantScrollTo).toHaveBeenLastCalledWith(1400);
		window.dispatchEvent(new Event('wheel'));
		vi.mocked(instantScrollTo).mockClear();
		resized();
		expect(instantScrollTo).not.toHaveBeenCalled();
		expect(disconnect).toHaveBeenCalled();
		context.restore(context.capture());
		context.dispose();
		vi.mocked(instantScrollTo).mockClear();
		resized();
		expect(instantScrollTo).not.toHaveBeenCalled();
	});

	it('keeps the offset outside section content, including above the article', () => {
		section(1400, 1200);
		const saved = context.capture();
		context.restore(saved);
		expect(instantScrollTo).toHaveBeenCalledWith(800);
	});

	it('does not reveal a closed section while restoring its header position', () => {
		const el = section(980, 40);
		el.innerHTML = '<button aria-expanded="false">Closed</button><div inert>Hidden text</div>';
		const click = vi.fn();
		el.addEventListener('click', click);
		context.restore(context.capture());
		expect(instantScrollTo).toHaveBeenCalledWith(800);
		expect(click).not.toHaveBeenCalled();
		expect(el.querySelector('button')).toHaveAttribute('aria-expanded', 'false');
	});

	it('degrades old and invalid snapshots to a finite offset', () => {
		section(400, 1200);
		context.restore({ kind: 'heading-index', index: 0, count: 1, y: 700 });
		expect(instantScrollTo).toHaveBeenLastCalledWith(700);
		context.restore({ kind: 'detail-section', index: 0, count: 1, progress: NaN, y: NaN });
		expect(instantScrollTo).toHaveBeenLastCalledWith(0);
	});
});
