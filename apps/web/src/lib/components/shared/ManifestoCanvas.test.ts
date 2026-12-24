import { cleanup, render } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ManifestoCanvas from './ManifestoCanvas.svelte';

const ticker = vi.hoisted(() => ({ subscribe: vi.fn(), unsubscribe: vi.fn() }));
const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock('@yesid/motion/utils/ticker', () => ticker);
vi.mock('@yesid/motion/stores/reducedMotion', () => ({
	isPrefersReducedMotion: () => motion.reduced,
}));

const intersectionObservers: IntersectionObserverStub[] = [];
class IntersectionObserverStub {
	observe = vi.fn();
	disconnect = vi.fn();
	unobserve = vi.fn();
	constructor(private readonly callback: IntersectionObserverCallback) {
		intersectionObservers.push(this);
	}
	trigger(isIntersecting: boolean) {
		this.callback(
			[{ isIntersecting } as IntersectionObserverEntry],
			this as unknown as IntersectionObserver,
		);
	}
}
const resizeObservers: ResizeObserverStub[] = [];
class ResizeObserverStub {
	observe = vi.fn();
	disconnect = vi.fn();
	unobserve = vi.fn();
	constructor(private readonly callback: ResizeObserverCallback) {
		resizeObservers.push(this);
	}
	trigger() { this.callback([], this as unknown as ResizeObserver); }
}
const context = {
	clearRect: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn(),
	moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), setTransform: vi.fn(),
	fillStyle: '', strokeStyle: '', lineWidth: 1,
} as unknown as CanvasRenderingContext2D;

function host() {
	const node = document.createElement('div');
	node.getBoundingClientRect = () => new DOMRect(0, 0, 320, 240);
	document.body.append(node);
	return node;
}

beforeEach(() => {
	vi.clearAllMocks();
	motion.reduced = false;
	intersectionObservers.length = 0;
	resizeObservers.length = 0;
	vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
	vi.stubGlobal('ResizeObserver', ResizeObserverStub);
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
});
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	document.body.replaceChildren();
});

describe('ManifestoCanvas', () => {
	it('gives simultaneous canvases independent ticker subscriptions when visible and releases on unmount', async () => {
		const first = render(ManifestoCanvas, { props: { containerEl: host() } });
		const second = render(ManifestoCanvas, { props: { containerEl: host() } });
		expect(ticker.subscribe).not.toHaveBeenCalled();
		intersectionObservers[0]!.trigger(true);
		intersectionObservers[1]!.trigger(true);
		expect(ticker.subscribe).toHaveBeenCalledTimes(2);
		const firstId = ticker.subscribe.mock.calls[0]![0];
		const secondId = ticker.subscribe.mock.calls[1]![0];
		expect(firstId).not.toBe(secondId);
		await first.unmount();
		expect(ticker.unsubscribe).toHaveBeenCalledExactlyOnceWith(firstId);
		expect(ticker.unsubscribe).not.toHaveBeenCalledWith(secondId);
		await second.unmount();
		expect(ticker.unsubscribe).toHaveBeenCalledTimes(2);
		expect(ticker.unsubscribe).toHaveBeenLastCalledWith(secondId);
	});

	it('resizes its static bitmap under reduced motion without a ticker subscription', () => {
		motion.reduced = true;
		const containerEl = host();
		const view = render(ManifestoCanvas, { props: { containerEl } });
		const canvas = view.getByTestId('manifesto-canvas') as HTMLCanvasElement;
		resizeObservers[0]!.trigger();
		expect(canvas.width).toBe(320);
		expect(canvas.height).toBe(240);
		containerEl.getBoundingClientRect = () => new DOMRect(0, 0, 480, 360);
		resizeObservers[0]!.trigger();
		expect(canvas.width).toBe(480);
		expect(canvas.height).toBe(360);
		expect(ticker.subscribe).not.toHaveBeenCalled();
	});

	it('hides every rendered element from assistive technology', () => {
		const view = render(ManifestoCanvas);
		for (const element of view.container.children) {
			expect(element.getAttribute('aria-hidden')).toBe('true');
		}
	});

	it('subscribes once containerEl binds and enters view, and releases on unmount', async () => {
		const container = host();
		const view = render(ManifestoCanvas, { props: { containerEl: undefined } });
		expect(ticker.subscribe).not.toHaveBeenCalled();
		await view.rerender({ containerEl: container });
		await tick();
		expect(ticker.subscribe).not.toHaveBeenCalled();
		intersectionObservers[0]!.trigger(true);
		expect(ticker.subscribe).toHaveBeenCalledTimes(1);
		const id = ticker.subscribe.mock.calls[0]![0];
		expect(ticker.unsubscribe).not.toHaveBeenCalled();
		await view.unmount();
		expect(ticker.unsubscribe).toHaveBeenCalledExactlyOnceWith(id);
	});

	it('sleeps the ticker once settled and re-subscribes on pointer movement using transform', () => {
		const containerEl = host();
		const view = render(ManifestoCanvas, { props: { containerEl } });
		const glow = view.container.querySelector<HTMLDivElement>('.manifesto__warm-glow')!;

		resizeObservers[0]!.trigger();
		intersectionObservers[0]!.trigger(true);
		const tickFrame = ticker.subscribe.mock.calls[0]![1] as () => void;

		// First visible tick paints the initial static nodes and unsubscribes immediately.
		tickFrame();
		expect(context.clearRect).toHaveBeenCalledTimes(1);
		expect(ticker.unsubscribe).toHaveBeenCalledTimes(1);

		// Pointer movement repositions the glow via transform and re-subscribes to the ticker.
		containerEl.dispatchEvent(new MouseEvent('mousemove', { clientX: 80, clientY: 80 }));
		expect(glow.style.transform).toContain('translate3d(');
		expect(glow.style.left).toBe('');
		expect(glow.style.top).toBe('');
		expect(ticker.subscribe).toHaveBeenCalledTimes(2);

		// Drive frames until the active nodes converge; ticker sleeps again once settled.
		for (let i = 0; i < 120; i++) tickFrame();
		const settledCalls = vi.mocked(context.clearRect).mock.calls.length;
		expect(settledCalls).toBeGreaterThan(1);
		expect(ticker.unsubscribe).toHaveBeenCalledTimes(2);

		// Leaving resets the transform and re-subscribes to fade back to base.
		containerEl.dispatchEvent(new MouseEvent('mouseleave'));
		expect(glow.style.transform).toBe('');
		expect(ticker.subscribe).toHaveBeenCalledTimes(3);
		tickFrame();
		expect(vi.mocked(context.clearRect).mock.calls.length).toBeGreaterThan(settledCalls);
	});

	it('does not spawn ripple elements on click and ignores unchanged resize callbacks', () => {
		const containerEl = host();
		render(ManifestoCanvas, { props: { containerEl } });

		resizeObservers[0]!.trigger();
		intersectionObservers[0]!.trigger(true);
		const tickFrame = ticker.subscribe.mock.calls[0]![1] as () => void;
		tickFrame();
		const paintedAfterFirstResize = vi.mocked(context.clearRect).mock.calls.length;
		expect(paintedAfterFirstResize).toBe(1);

		// A same-size resize notification (e.g. mobile chrome toggle) must not clear or repaint.
		resizeObservers[0]!.trigger();
		tickFrame();
		expect(vi.mocked(context.clearRect).mock.calls.length).toBe(paintedAfterFirstResize);

		// Clicking the container must not append any ripple nodes.
		const childrenBefore = containerEl.children.length;
		containerEl.dispatchEvent(new MouseEvent('click', { clientX: 80, clientY: 80 }));
		expect(containerEl.children.length).toBe(childrenBefore);
		expect(containerEl.querySelector('.manifesto__ripple, .manifesto__ripple-inner')).toBeNull();
	});
});
