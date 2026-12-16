<script lang="ts">
	import { onMount } from 'svelte';
	import { clock } from '@yesid/ui/state';
	import { TerminalPanel } from '@yesid/ui/brand';
	import type { ContactContent } from '#lib/types.ts';
	import { fetchFreshWeather, type WeatherData } from '#lib/utils/weather-refresh.ts';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale, intl } from '#lib/utils/locale-context.ts';
	import { directContactChannel } from '#lib/utils/high-intent-links.ts';
	import { trackLinkActivation } from '#lib/analytics/site-events.ts';

	const locale = getLocale();

	let {
		contactPage,
		weather = null,
	}: {
		contactPage: ContactContent;
		weather?: WeatherData | null;
	} = $props();

	let freshWeather = $state<WeatherData | null>(null);
	let hydrated = $state(false);
	const currentWeather = $derived(freshWeather ?? weather);

	const replyTime = $derived(resolveLocale(contactPage.infoTerminal.responseTime, locale));
	const connectLabel = $derived(resolveLocale(contactPage.infoTerminal.sectionLabels.connect, locale));

	// Local time (Montreal), client-only because the page is prerendered.
	const montrealTime = intl.dateTime('en', {
		timeZone: 'America/Montreal',
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
		timeZoneName: 'short',
	});
	const localTime = $derived(hydrated ? montrealTime.format(clock.now) : '');
	$effect(() => clock.subscribe());

	onMount(() => {
		hydrated = true;
		void fetchFreshWeather(locale).then((w) => {
			if (w) freshWeather = w;
		});
	});

	function handleContactChannelClick(event: MouseEvent, social: ContactContent['socials'][number]): void {
		if (social.icon === 'calendar') {
			trackLinkActivation(event, 'booking_click', { placement: 'contact' });
			return;
		}
		const channel = directContactChannel(social.href);
		if (channel) trackLinkActivation(event, 'direct_contact_click', { placement: 'contact', channel });
	}
</script>

<TerminalPanel
	title={contactPage.infoTerminal.title}
	rule="line"
	class="h-full min-w-0"
	data-testid="contact-info-terminal"
>
	<div class="contact-term">
		<div class="contact-block">
			<h2 class="contact-label">{resolveLocale(contactPage.infoTerminal.sectionLabels.location, locale)}</h2>
			<p class="contact-value">{resolveLocale(contactPage.infoTerminal.location, locale)}</p>
			<!-- Keep the weather line present from first paint so async weather arrival causes no layout shift. -->
			<p class="contact-small contact-weather" aria-hidden={currentWeather ? undefined : 'true'}>
				{#if currentWeather}{currentWeather.temp}°C · <span class="capitalize">{currentWeather.condition}</span>{:else}&nbsp;{/if}
			</p>
			<!-- Keep the line present from first paint so hydrated time arrival causes no layout shift. -->
			<p class="contact-small" aria-hidden={localTime ? undefined : 'true'}><time>{localTime || '\u00a0'}</time></p>
			<p class="contact-small" data-testid="contact-reply-time">{replyTime}</p>
		</div>

		<div class="contact-block">
			<h2 class="contact-label">{resolveLocale(contactPage.infoTerminal.sectionLabels.languages, locale)}</h2>
			<p class="contact-value">{resolveLocale(contactPage.infoTerminal.languages, locale)}</p>
		</div>

		{#if contactPage.infoTerminal.bestFit?.length}
			<div class="contact-block" data-testid="contact-best-fit">
				{#if contactPage.infoTerminal.sectionLabels.bestFit}
					<h2 class="contact-label">{resolveLocale(contactPage.infoTerminal.sectionLabels.bestFit, locale)}</h2>
				{/if}
				<ul class="contact-fit">
					{#each contactPage.infoTerminal.bestFit as line}
						<li>{resolveLocale(line, locale)}</li>
					{/each}
				</ul>
			</div>
		{/if}

		<div class="contact-block">
			<h2 class="contact-label" data-testid="contact-connect-label">{connectLabel}</h2>
			<ul class="contact-connect">
				{#each contactPage.socials as social}
					<li>
						<a
							href={social.href}
							data-testid="contact-social-{social.icon}"
							onclick={(event) => handleContactChannelClick(event, social)}
							onauxclick={(event) => handleContactChannelClick(event, social)}
							class="contact-lift"
							{...social.icon === 'email' ? {} : { target: '_blank', rel: 'noopener noreferrer' }}
						>
							<span class="contact-arrow" aria-hidden="true">→</span>
							<span class="contact-connect-label">{resolveLocale(social.label, locale)}</span>
							{#if social.icon === 'calendar'}
								<span class="contact-connect-suffix">{social.href.replace(/^https?:\/\//, '')}</span>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
		</div>
	</div>
</TerminalPanel>

<style>
	.contact-term {
		font-family: var(--font-mono);
		font-size: var(--text-body);
		line-height: 1.625;
	}
	.contact-block + .contact-block {
		margin-top: 1rem;
	}
	.contact-label {
		margin: 0 0 0.25rem;
		font-family: var(--font-mono);
		font-size: var(--text-caption);
		font-weight: 400;
		line-height: 1.5;
		letter-spacing: 2px;
		text-transform: uppercase;
		color: var(--primary);
	}
	.contact-value,
	.contact-fit li {
		color: var(--secondary-foreground);
	}
	.contact-fit {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.contact-small {
		margin-top: 0.125rem;
		font-size: var(--text-small);
		color: var(--secondary-foreground);
	}
	.contact-weather {
		color: var(--accent-text);
	}
	.contact-connect {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}
	.contact-connect a {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: 0.5rem;
		min-height: var(--size-tap-min);
		padding: calc(0.75rem - 1px) calc(0.5rem - 1px);
		color: var(--foreground);
		text-decoration: none;
	}
	.contact-arrow {
		color: var(--primary);
	}
	.contact-connect-label {
		font-size: var(--text-small);
	}
	.contact-connect-suffix {
		font-size: var(--text-small);
		color: var(--muted-foreground);
	}
	.contact-lift {
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		transition:
			border-color var(--duration-fast) var(--ease-default),
			translate var(--duration-fast) var(--ease-default);
	}
	.contact-lift:hover {
		border-color: var(--border-brand-active);
		translate: 0 -1px;
	}
	.contact-lift:active {
		translate: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.contact-lift,
		.contact-lift:hover {
			transition: none;
			translate: none;
		}
	}
</style>
