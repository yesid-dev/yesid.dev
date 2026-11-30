<script lang="ts">
	import { onMount } from 'svelte';
	import { browser } from '$app/env';
	import { siteLabels } from '#lib/content/index.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { buildMermaidThemeVariables } from '#lib/utils/mermaid-theme.ts';
	import { articleMediaLabels, getArticleMedia } from '#lib/media/article-media.svelte.ts';

	let { code }: { code: string } = $props();

	const locale = getLocale();
	const failureMessage = siteLabels.ui.diagramFailure;
	const media = getArticleMedia();

	let svg = $state('');
	let renderError = $state('');
	let root: HTMLElement | null = null;

	const source = $derived(cleanMermaidSource(code));
	const architectureDiagramLabel = $derived(resolveLocale(siteLabels.a11y.architectureDiagram, locale));

	function cleanMermaidSource(value: string): string {
		const trimmed = value.trim();
		return trimmed.replace(/^mermaid\s*\n/i, '').trim();
	}

	onMount(() => {
		if (!browser || !source) return;

		let cancelled = false;
		let observer: MutationObserver | null = null;
		let viewObserver: IntersectionObserver | null = null;
		let idleId: number | null = null;
		let timeoutId: ReturnType<typeof setTimeout> | null = null;
		let renderToken = 0;
		let queued = false;
		let started = false;

		function cancelDeferredStart(): void {
			viewObserver?.disconnect();
			viewObserver = null;
			if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
				window.cancelIdleCallback(idleId);
				idleId = null;
			}
			if (timeoutId !== null) {
				clearTimeout(timeoutId);
				timeoutId = null;
			}
		}

		async function renderDiagram(): Promise<void> {
			const token = ++renderToken;
			try {
				renderError = '';
				const mermaid = (await import('mermaid')).default;
				mermaid.initialize({
					startOnLoad: false,
					securityLevel: 'strict',
					theme: 'base',
					themeVariables: buildMermaidThemeVariables(root),
					flowchart: {
						curve: 'basis',
						htmlLabels: false,
					},
				});
				const id = `mermaid-${Math.random().toString(36).slice(2)}`;
				const rendered = await mermaid.render(id, source);
				if (!cancelled && token === renderToken) svg = rendered.svg;
			} catch {
				if (!cancelled && token === renderToken) renderError = resolveLocale(failureMessage, locale);
			}
		}

		function queueRender(): void {
			if (queued) return;
			queued = true;
			requestAnimationFrame(() => {
				queued = false;
				void renderDiagram();
			});
		}

		function start(): void {
			if (started || cancelled) return;
			started = true;
			cancelDeferredStart();
			void renderDiagram();
			observer = new MutationObserver(queueRender);
			observer.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ['data-theme', 'class'],
			});
		}

		// Render immediately once near the viewport, or in idle time when off-screen so
		// long articles don't block initial paint/scrolling while still settling for
		// scroll-restoration and accessibility checks without requiring scroll.
		const box = root?.getBoundingClientRect();
		if (typeof IntersectionObserver !== 'undefined' && root && box && (box.width > 0 || box.height > 0)) {
			viewObserver = new IntersectionObserver(
				(entries) => {
					if (entries.some((entry) => entry.isIntersecting)) start();
				},
				{ rootMargin: '400px 0px' },
			);
			viewObserver.observe(root);
			if (typeof window.requestIdleCallback === 'function') {
				idleId = window.requestIdleCallback(() => start(), { timeout: 1500 });
			} else {
				timeoutId = setTimeout(start, 120);
			}
		} else {
			start();
		}

		return () => {
			cancelled = true;
			cancelDeferredStart();
			observer?.disconnect();
		};
	});
</script>

<figure class="mermaid-diagram" data-testid="mermaid-diagram" data-rendering={Boolean(source) && !svg && !renderError} bind:this={root}>
	{#if media && svg}
		<div class="mermaid-diagram__preview">
			<div class="mermaid-diagram__drawing" role="img" aria-label={architectureDiagramLabel}>{@html svg}</div>
			<button type="button" class="mermaid-diagram__surface mermaid-diagram__open" aria-label={articleMediaLabels[locale].diagram} onclick={(event) => { event.stopPropagation(); media.openDiagram(svg, architectureDiagramLabel, event.currentTarget); }}>
				<span class="mermaid-diagram__label">{articleMediaLabels[locale].diagram}</span>
			</button>
		</div>
	{:else}
	<div class="mermaid-diagram__surface" aria-label={architectureDiagramLabel}>
		{#if svg}
			{@html svg}
		{:else}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<pre class="mermaid-diagram__fallback" tabindex="0"><code>{source}</code></pre>
		{/if}
	</div>
	{/if}
	{#if renderError}
		<figcaption>{renderError}</figcaption>
	{/if}
</figure>

<style>
	.mermaid-diagram {
		margin: 1.25rem 0 0;
		border: 1px solid color-mix(in srgb, var(--primary) 28%, transparent);
		border-radius: var(--radius-sm);
		background:
			linear-gradient(135deg, color-mix(in srgb, var(--primary) 8%, transparent), transparent 42%),
			color-mix(in srgb, var(--card) 92%, var(--background));
		padding: 1rem;
	}

	.mermaid-diagram__surface {
		overflow-x: auto;
		min-block-size: var(--size-tap-min);
	}
	.mermaid-diagram__preview { position: relative; padding-block-end: var(--size-tap-min); }
	.mermaid-diagram__open { position: absolute; inset: 0; display: flex; align-items: flex-end; justify-content: flex-end; width: 100%; border: 0; padding: 0; color: inherit; background: transparent; text-align: inherit; cursor: zoom-in; }
	.mermaid-diagram__open:focus-visible { outline: 3px solid var(--ring); outline-offset: -3px; }
	.mermaid-diagram__label { display: flex; align-items: center; min-block-size: var(--size-tap-min); padding-inline: 0.5rem; font-family: var(--font-mono); font-size: var(--text-caption); }

	.mermaid-diagram__surface :global(svg), .mermaid-diagram__drawing :global(svg) {
		display: block;
		width: 100%;
		max-width: 100%;
		height: auto;
		margin-inline: auto;
	}

	.mermaid-diagram__fallback {
		margin: 0;
		background: transparent;
		white-space: pre;
	}

	:global([data-theme="light"]) .mermaid-diagram {
		background:
			linear-gradient(135deg, color-mix(in srgb, var(--primary) 10%, transparent), transparent 42%),
			var(--card);
	}

	figcaption {
		margin-top: 0.75rem;
		color: color-mix(in srgb, var(--foreground) 65%, transparent);
		font-size: var(--text-caption);
	}
</style>
