<!--
  Circuit-node backdrop for brand headers: grid nodes glow and link up near the pointer.
  It fills `containerEl`, which must be positioned, and listens on it.
  Static nodes under reduced motion. Decorative.
-->
<script lang="ts" module>
	export interface ManifestoCanvasProps {
		containerEl?: HTMLElement;
	}
</script>

<script lang="ts">
	import { isPrefersReducedMotion } from '@yesid/motion/stores/reducedMotion';
	import { subscribe, unsubscribe } from '@yesid/motion/utils/ticker';

	let { containerEl }: ManifestoCanvasProps = $props();

	const GRID = 80;
	const PROXIMITY = 120;
	const TRACE_PROXIMITY = 160;
	const uid = $props.id();
	const subscriptionId = `manifesto-canvas-${uid}`;

	let canvas: HTMLCanvasElement;
	let ctx: CanvasRenderingContext2D | null = null;
	let warmGlow: HTMLDivElement;
	let width = 0;
	let height = 0;
	let dpr = 1;
	let hostRect: DOMRect | null = null;
	let mouseX = -999;
	let mouseY = -999;
	let isVisible = false;
	let dirty = true;
	let subscribed = false;

	function syncTicker() {
		const shouldRun = isVisible && dirty;
		if (shouldRun && !subscribed) {
			subscribe(subscriptionId, animate);
			subscribed = true;
		} else if (!shouldRun && subscribed) {
			unsubscribe(subscriptionId);
			subscribed = false;
		}
	}

	interface CircuitNode {
		x: number;
		y: number;
		baseOpacity: number;
		currentOpacity: number;
		targetOpacity: number;
		size: number;
		glowSize: number;
	}

	let nodes: CircuitNode[] = [];

	// Canvas can't read CSS variables while drawing, so it mirrors --primary-rgb.
	let primaryRgb = '224,120,0';
	function readPrimaryRgb() {
		const v = getComputedStyle(document.documentElement).getPropertyValue('--primary-rgb').trim();
		if (v) primaryRgb = v.split(/\s+/).join(',');
	}

	function paintStatic() {
		if (!ctx) return;
		ctx.clearRect(0, 0, width, height);
		for (const node of nodes) {
			ctx.beginPath();
			ctx.arc(node.x, node.y, node.size, 0, Math.PI * 2);
			ctx.fillStyle = `rgba(${primaryRgb},${node.baseOpacity})`;
			ctx.fill();
		}
	}

	function generateNodes() {
		nodes = [];
		for (let x = GRID; x < width; x += GRID) {
			for (let y = GRID; y < height; y += GRID) {
				const baseOpacity = 0.06 + Math.random() * 0.06;
				nodes.push({
					x,
					y,
					baseOpacity,
					currentOpacity: baseOpacity,
					targetOpacity: baseOpacity,
					size: 1.5 + Math.random() * 1.5,
					glowSize: 0,
				});
			}
		}
		dirty = true;
	}

	function resize(host: HTMLElement): boolean {
		const rect = host.getBoundingClientRect();
		hostRect = rect;
		const nextWidth = Math.round(rect.width);
		const nextHeight = Math.round(rect.height);
		const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
		if (nextWidth === width && nextHeight === height && nextDpr === dpr) return false;
		width = nextWidth;
		height = nextHeight;
		dpr = nextDpr;
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
		generateNodes();
		return true;
	}

	function invalidateRect() {
		hostRect = null;
	}

	function pointAt(clientX: number, clientY: number) {
		if (!containerEl) return;
		const rect = hostRect ?? (hostRect = containerEl.getBoundingClientRect());
		mouseX = clientX - rect.left;
		mouseY = clientY - rect.top;
		const dx = mouseX - rect.width / 2;
		const dy = mouseY - rect.height / 2;
		warmGlow.style.transform = `translate3d(${dx}px, ${dy}px, 0) translate(-50%, -50%)`;
		dirty = true;
		syncTicker();
	}

	function onMouseMove(e: MouseEvent) {
		pointAt(e.clientX, e.clientY);
	}

	function onTouchMove(e: TouchEvent) {
		const touch = e.touches[0];
		if (!touch) return;
		pointAt(touch.clientX, touch.clientY);
	}

	function onMouseLeave() {
		mouseX = -999;
		mouseY = -999;
		warmGlow.style.transform = '';
		dirty = true;
		syncTicker();
	}

	function animate() {
		if (!isVisible || !ctx || !dirty) return;
		ctx.clearRect(0, 0, width, height);

		const activeNodes: CircuitNode[] = [];
		let stillMoving = false;

		for (const node of nodes) {
			const dx = mouseX - node.x;
			const dy = mouseY - node.y;
			const dist = Math.sqrt(dx * dx + dy * dy);

			if (dist < PROXIMITY) {
				const factor = 1 - dist / PROXIMITY;
				node.targetOpacity = node.baseOpacity + factor * 0.5;
				node.glowSize = factor * 12;
				activeNodes.push(node);
			} else {
				node.targetOpacity = node.baseOpacity;
				if (node.glowSize > 0) {
					node.glowSize = Math.max(0, node.glowSize - 0.5);
					if (node.glowSize > 0) stillMoving = true;
				}
			}

			const diff = node.targetOpacity - node.currentOpacity;
			if (Math.abs(diff) > 0.002) {
				node.currentOpacity += diff * 0.15;
				stillMoving = true;
			} else {
				node.currentOpacity = node.targetOpacity;
			}

			if (node.glowSize > 0.5) {
				ctx.beginPath();
				ctx.arc(node.x, node.y, node.glowSize, 0, Math.PI * 2);
				ctx.fillStyle = `rgba(${primaryRgb},${node.currentOpacity * 0.3})`;
				ctx.fill();
			}

			ctx.beginPath();
			ctx.arc(node.x, node.y, node.size, 0, Math.PI * 2);
			ctx.fillStyle = `rgba(${primaryRgb},${node.currentOpacity})`;
			ctx.fill();
		}

		for (let i = 0; i < activeNodes.length; i++) {
			for (let j = i + 1; j < activeNodes.length; j++) {
				const a = activeNodes[i]!;
				const b = activeNodes[j]!;
				const dist = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
				if (dist < TRACE_PROXIMITY) {
					ctx.beginPath();
					ctx.moveTo(a.x, a.y);
					ctx.lineTo(b.x, b.y);
					ctx.strokeStyle = `rgba(${primaryRgb},${(1 - dist / TRACE_PROXIMITY) * 0.25})`;
					ctx.lineWidth = 1;
					ctx.stroke();
				}
			}
		}

		if (!stillMoving) {
			dirty = false;
			syncTicker();
		}
	}

	$effect(() => {
		const host = containerEl;
		if (!host) return;
		ctx = canvas.getContext('2d');
		if (!ctx) return;

		const reducedMotion = isPrefersReducedMotion();
		const resizeObserver = new ResizeObserver(() => {
			readPrimaryRgb();
			if (!resize(host)) return;
			if (reducedMotion) paintStatic();
			else if (isVisible) {
				animate();
				syncTicker();
			}
		});
		resizeObserver.observe(host);

		const onThemeChange = () => {
			readPrimaryRgb();
			dirty = true;
			if (reducedMotion) paintStatic();
			else syncTicker();
		};
		document.addEventListener('themechange', onThemeChange);

		if (reducedMotion) {
			return () => {
				resizeObserver.disconnect();
				document.removeEventListener('themechange', onThemeChange);
			};
		}

		// Painting and ticker subscription pause completely while off-screen or settled.
		const visibilityObserver = new IntersectionObserver(
			(entries) => {
				isVisible = entries.at(-1)?.isIntersecting ?? isVisible;
				if (isVisible) hostRect = null;
				syncTicker();
			},
			{ rootMargin: '50px' },
		);
		visibilityObserver.observe(host);
		window.addEventListener('scroll', invalidateRect, { passive: true });

		host.addEventListener('mousemove', onMouseMove);
		host.addEventListener('mouseleave', onMouseLeave);
		host.addEventListener('touchmove', onTouchMove, { passive: true });

		return () => {
			if (subscribed) {
				unsubscribe(subscriptionId);
				subscribed = false;
			}
			hostRect = null;
			resizeObserver.disconnect();
			visibilityObserver.disconnect();
			window.removeEventListener('scroll', invalidateRect);
			host.removeEventListener('mousemove', onMouseMove);
			host.removeEventListener('mouseleave', onMouseLeave);
			host.removeEventListener('touchmove', onTouchMove);
			document.removeEventListener('themechange', onThemeChange);
		};
	});
</script>

<canvas
	bind:this={canvas}
	class="manifesto__canvas"
	data-testid="manifesto-canvas"
	aria-hidden="true"
></canvas>
<div
	bind:this={warmGlow}
	class="manifesto__warm-glow"
	aria-hidden="true"
></div>

<style>
	.manifesto__canvas {
		opacity: var(--manifesto-background-strength);
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: var(--z-content);
		pointer-events: none;
	}

	.manifesto__warm-glow {
		opacity: var(--manifesto-background-strength);
		position: absolute;
		left: 50%;
		top: 50%;
		width: 800px;
		height: 500px;
		background: radial-gradient(
			ellipse,
			color-mix(in srgb, var(--glow) 6%, transparent) 0%,
			color-mix(in srgb, var(--accent) 2%, transparent) 30%,
			transparent 60%
		);
		transform: translate3d(0, 0, 0) translate(-50%, -50%);
		will-change: transform;
		pointer-events: none;
		transition: transform 0.8s ease-out;
		z-index: var(--z-base);
	}

	/* The dark board's 6%/2% cast disappears on paper; light mode lifts it to read the same. */
	:global([data-theme='light']) .manifesto__warm-glow {
		background: radial-gradient(
			ellipse,
			color-mix(in srgb, var(--glow) 16%, transparent) 0%,
			color-mix(in srgb, var(--accent) 8%, transparent) 30%,
			transparent 60%
		);
	}
</style>
