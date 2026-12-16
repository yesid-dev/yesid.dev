<script lang="ts">
	import { onMount } from 'svelte';
	import {
		BlueprintShell,
		BlueprintAzurSide,
		BlueprintBridge,
		BlueprintCatenary,
		BlueprintSignal,
		BlueprintStationSection,
		BlueprintGeology,
		BlueprintTBM,
		BlueprintTunnelSection,
		BlueprintVentShaft,
		BlueprintTransitRoute,
		BlueprintInterfaceSuite,
		BlueprintDataPipeline,
		BlueprintCodeSystem,
	} from '#lib/components/blueprints/index.ts';

	// SSR renders every sheet so first paint matches all viewports; after mount prune the
	// 5 desktop-only sheets that CSS hides below 768px so phones don't carry dead SVG DOM.
	let compact = $state(false);

	onMount(() => {
		if (typeof window.matchMedia !== 'function') return;
		const mq = window.matchMedia('(max-width: 767px)');
		const sync = () => { compact = mq.matches; };
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
</script>

<BlueprintShell
	normalizeTextFont={false}
	class="cta-blueprint-background"
	labels={['SEC-CTA / MOVE', 'DWG: MOVE-04', 'SCALE NTS | REV.A']}
	data-testid="cta-blueprint-background"
>
	{#snippet hero()}
		<BlueprintAzurSide class="h-full w-full" />
	{/snippet}

	{#snippet details()}
		<BlueprintBridge class="edge-detail cta-sheet cta-sheet--bridge" />
		{#if !compact}
			<BlueprintCatenary class="edge-detail cta-sheet cta-sheet--catenary" />
		{/if}
		<BlueprintTunnelSection class="edge-detail cta-sheet cta-sheet--tunnel" />
		{#if !compact}
			<BlueprintGeology class="edge-detail cta-sheet cta-sheet--geology" />
		{/if}
		<BlueprintInterfaceSuite class="edge-detail cta-sheet cta-sheet--interface" />
		{#if !compact}
			<BlueprintSignal class="edge-detail cta-sheet cta-sheet--signal" />
			<BlueprintVentShaft class="edge-detail cta-sheet cta-sheet--vent-shaft" />
		{/if}
		<BlueprintTransitRoute class="edge-detail cta-sheet cta-sheet--transit" />
		{#if !compact}
			<BlueprintTBM class="edge-detail cta-sheet cta-sheet--tbm" />
		{/if}
		<BlueprintDataPipeline class="edge-detail cta-sheet cta-sheet--pipeline" />
		<BlueprintStationSection class="edge-detail cta-sheet cta-sheet--station" />
		<BlueprintCodeSystem class="edge-detail cta-sheet cta-sheet--code" />
	{/snippet}
</BlueprintShell>

<style>
	:global(.cta-blueprint-background) {
		pointer-events: none;
		contain: strict;
		content-visibility: auto;
		opacity: var(--cta-blueprint-ink, 0.55);
	}

	:global(.cta-sheet) {
		max-width: none;
	}

	:global(.cta-sheet--bridge) {
		top: -1%;
		left: -4%;
		width: 40%;
		height: 32%;
		opacity: 0.15;
	}

	:global(.cta-sheet--catenary) {
		top: 0;
		left: 28%;
		width: 30%;
		height: 24%;
		opacity: 0.16;
	}

	:global(.cta-sheet--tunnel) {
		top: -3%;
		left: 44%;
		width: 14%;
		height: 44%;
		opacity: 0.18;
	}

	:global(.cta-sheet--geology) {
		top: 14%;
		left: 18%;
		width: 58%;
		height: 34%;
		opacity: 0.15;
	}

	:global(.cta-sheet--interface) {
		top: -4%;
		right: -2%;
		width: 31%;
		height: 56%;
		opacity: 0.17;
	}

	:global(.cta-sheet--signal) {
		top: 18%;
		left: 0;
		width: 7%;
		height: 38%;
		opacity: 0.17;
	}

	:global(.cta-sheet--vent-shaft) {
		top: 14%;
		right: 0;
		width: 6.5%;
		height: 50%;
		opacity: 0.17;
	}

	:global(.cta-sheet--transit) {
		bottom: clamp(9%, calc(9% + (100vw - 1512px) * 0.12), 20%);
		left: -3%;
		width: 34%;
		height: 36%;
		opacity: 0.2;
	}

	:global(.cta-sheet--tbm) {
		bottom: clamp(40%, calc(40% + (100vw - 1512px) * 0.11), 50%);
		left: 5%;
		width: 55%;
		height: 30%;
		opacity: 0.16;
	}

	:global(.cta-sheet--pipeline) {
		bottom: clamp(18%, calc(18% + (100vw - 1512px) * 0.13), 30%);
		left: 28%;
		width: 39%;
		height: 39%;
		opacity: 0.18;
	}

	:global(.cta-sheet--station) {
		bottom: clamp(10%, calc(10% + (100vw - 1512px) * 0.13), 22%);
		left: 62%;
		width: 15%;
		height: 28%;
		opacity: 0.18;
	}

	:global(.cta-sheet--code) {
		right: -3%;
		bottom: clamp(11%, calc(11% + (100vw - 1512px) * 0.14), 24%);
		width: 26%;
		height: 52%;
		opacity: 0.16;
	}

	@media (--desktop-max) {
		:global(.cta-sheet--bridge) {
			top: -2%;
			left: -8%;
			width: 60%;
			height: 27%;
		}

		:global(.cta-sheet--catenary) {
			top: 0;
			left: 28%;
			width: 42%;
			height: 22%;
		}

		:global(.cta-sheet--tunnel) {
			top: -3%;
			left: 45%;
			width: 20%;
			height: 42%;
		}

		:global(.cta-sheet--geology) {
			top: 20%;
			left: 14%;
			width: 72%;
			height: 24%;
		}

		:global(.cta-sheet--interface) {
			top: -2%;
			right: -8%;
			width: 42%;
			height: 48%;
		}

		:global(.cta-sheet--signal) {
			top: 27%;
			left: -1%;
			width: 9.5%;
			height: 34%;
		}

		:global(.cta-sheet--vent-shaft) {
			top: 24%;
			right: -1%;
			width: 9%;
			height: 46%;
		}

		:global(.cta-sheet--transit) {
			bottom: -3%;
			left: -8%;
			width: 48%;
			height: 32%;
		}

		:global(.cta-sheet--tbm) {
			bottom: 23%;
			left: 0;
			width: 74%;
			height: 22%;
		}

		:global(.cta-sheet--pipeline) {
			bottom: -2%;
			left: 21%;
			width: 52%;
			height: 30%;
		}

		:global(.cta-sheet--station) {
			bottom: -4%;
			left: 62%;
			width: 24%;
			height: 27%;
		}

		:global(.cta-sheet--code) {
			right: -10%;
			bottom: -10%;
			width: 38%;
			height: 45%;
		}
	}

	@media (--tablet-max) {
		:global(.cta-sheet--catenary),
		:global(.cta-sheet--geology),
		:global(.cta-sheet--signal),
		:global(.cta-sheet--vent-shaft),
		:global(.cta-sheet--tbm) {
			display: none;
		}

		:global(.cta-sheet--bridge) {
			top: -2%;
			left: -62%;
			width: 140%;
			height: 30%;
		}

		:global(.cta-sheet--tunnel) {
			top: 3%;
			right: -24%;
			left: auto;
			width: 64%;
			height: 49%;
		}

		:global(.cta-sheet--interface) {
			top: 18%;
			right: auto;
			left: -43%;
			width: 112%;
			height: 52%;
		}

		:global(.cta-sheet--transit) {
			top: 44%;
			bottom: auto;
			left: -54%;
			width: 148%;
			height: 30%;
		}

		:global(.cta-sheet--pipeline) {
			bottom: 3%;
			left: -44%;
			width: 118%;
			height: 28%;
		}

		:global(.cta-sheet--station) {
			top: 31%;
			right: -42%;
			bottom: auto;
			left: auto;
			width: 94%;
			height: 28%;
		}

		:global(.cta-sheet--code) {
			right: -48%;
			bottom: -15%;
			width: 108%;
			height: 52%;
		}
	}
</style>
