<!--
  Contact page: ListingRail heading beside two TerminalPanels (info panel and contact form).
  Follows the labelled-field recipe with visible labels, field descriptions, and an error summary.
-->
<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { resolveLocale } from '#lib/utils/locale.ts';
	import { getLocale } from '#lib/utils/locale-context.ts';
	import { siteMeta } from '#lib/content/site-meta.ts';
	import type { ContactContent } from '#lib/types.ts';
	import { TerminalPanel } from '@yesid/ui/brand';
	import { ListingRail, PageSection, PageSections } from '@yesid/ui/layout';
	import { Button } from '@yesid/ui/button';
	import { Field, Input, Textarea } from '@yesid/ui/input';
	import { bookingHref } from '#lib/utils/high-intent-links.ts';
	import { trackLinkActivation } from '#lib/analytics/site-events.ts';
	import ContactInfoTerminal from './ContactInfoTerminal.svelte';
	import { createContactForm } from './contact-form.svelte.ts';

	const locale = getLocale();

	let {
		contactPage,
	}: {
		contactPage: ContactContent;
	} = $props();

	const contactEmail = siteMeta.links.email;
	const pageTitle = $derived(resolveLocale(contactPage.pageTitle, locale));
	const successReplyTime = $derived(resolveLocale(contactPage.success.responseTime, locale));
	const formHeading = $derived(resolveLocale(contactPage.formTerminal.heading, locale));

	const requiredId = 'contact-required';
	const messageHintId = 'contact-message-hint';

	const form = createContactForm({
		getContactPage: () => contactPage,
		locale,
		contactEmail,
	});

	// Disable submit until hydration so prerendered static HTML never triggers a native GET submit.
	let hydrated = $state(false);
	onMount(() => {
		hydrated = true;
	});
	onDestroy(() => {
		form.destroy();
	});
</script>

<div class="contact-page" data-testid="page-contact" data-register="task">
	<PageSections divider="hand-drawn">
		<PageSection class="contact-section" aria-labelledby="contact-title">
			<ListingRail heading={pageTitle} titleId="contact-title" clipAtHeader={false} />
			<div class="contact-content">
				<div class="contact-panels">
					<ContactInfoTerminal {contactPage} />

					<TerminalPanel
						title={contactPage.formTerminal.title}
						rule="line"
						class="h-full min-w-0"
						data-testid="contact-form-terminal"
					>
						<div class="contact-term">
							<h2 class="sr-only" id="contact-form-heading">{formHeading}</h2>
							{#if !form.showSuccess}
								<form
									onsubmit={form.submit}
									novalidate
									class="contact-form"
									aria-labelledby="contact-form-heading"
									aria-busy={form.sending ? 'true' : undefined}
								>
									{#if form.errorCount > 0}
										<div
											bind:this={form.summaryEl}
											tabindex="-1"
											role="group"
											aria-labelledby="contact-error-summary-heading"
											data-testid="contact-error-summary"
											class="contact-box"
										>
											<p id="contact-error-summary-heading">
												{resolveLocale(contactPage.validation.errorSummary, locale).replace('{count}', String(form.errorCount))}
											</p>
											<ul class="contact-summary-list">
												{#each form.fields as { key }}
													{#if form.errors[key]}
														<li>
															<a href={`#${form.fieldId(key)}`} onclick={(event) => form.focusField(event, key)}>{form.errors[key]}</a>
														</li>
													{/if}
												{/each}
											</ul>
										</div>
									{/if}

									<p class="contact-required" id={requiredId}>{resolveLocale(contactPage.formTerminal.requiredGuidance, locale)}</p>
									<noscript>
										<p>
											{resolveLocale(contactPage.formTerminal.noScript, locale)}
											<a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
										</p>
									</noscript>

									<div class="contact-fields">
										{#each form.fields as { key, state }}
											{@const errorText = form.errors[key] ? `✗ ${form.errors[key]}` : undefined}
											<Field
												label={`${form.fieldLabel(key)}:`}
												id={form.fieldId(key)}
												error={errorText}
												class="contact-field"
											>
												{#snippet children({ id, describedBy: fieldDescribedBy, invalid })}
													{@const ariaDescribedBy = [requiredId, key === 'message' ? messageHintId : '', fieldDescribedBy].filter(Boolean).join(' ')}
													{#if key === 'message'}
														<!-- Visible hint above the box so the prompt remains readable while typing. -->
														<p class="contact-hint" id={messageHintId}>
															{resolveLocale(contactPage.formTerminal.fields.message.placeholder, locale)}
														</p>
														<Textarea
															{id}
															name={key}
															required
															readonly={form.sending || undefined}
															{invalid}
															data-handoff-focus={`contact-${key}`}
															aria-describedby={ariaDescribedBy}
															class="contact-input"
															bind:value={state.value}
															rows={6}
														/>
													{:else}
														<Input
															{id}
															name={key}
															required
															readonly={form.sending || undefined}
															{invalid}
															data-handoff-focus={`contact-${key}`}
															aria-describedby={ariaDescribedBy}
															class="contact-input"
															type={key === 'email' ? 'email' : 'text'}
															autocomplete={key}
															autocapitalize={key === 'email' ? 'off' : undefined}
															spellcheck={key === 'email' ? false : undefined}
															placeholder={resolveLocale(contactPage.formTerminal.fields[key].placeholder, locale)}
															bind:value={state.value}
														/>
													{/if}
												{/snippet}
											</Field>
										{/each}

										{#if form.sendFailed}
											<div bind:this={form.failureEl} tabindex="-1" class="contact-box" data-testid="contact-send-error">
												<p>
													✗ {form.failureParts.before}{#if form.failureParts.linked}<a class="contact-inline-target" href={`mailto:${contactEmail}`}>{contactEmail}</a>{/if}{form.failureParts.after}
												</p>
											</div>
										{/if}

										<Button
											variant="conversion"
											size="cta"
											type="submit"
											disabled={!hydrated}
											aria-disabled={form.sending ? 'true' : undefined}
											data-testid="contact-submit"
											wrap
											class="min-h-11 motion-reduce:transition-none motion-reduce:translate-none"
										>
											{form.sending
												? resolveLocale(contactPage.success.sending, locale)
												: resolveLocale(contactPage.formTerminal.submitLabel, locale)}
										</Button>

										<p class="contact-book">
											<span class="contact-book-prompt">{resolveLocale(contactPage.formTerminal.bookingPrompt, locale)}</span>
											<a
												href={bookingHref(contactPage.socials)}
												target="_blank"
												rel="noopener"
												data-testid="contact-booking-link"
												class="contact-lift"
												onclick={(event) => trackLinkActivation(event, 'booking_click', { placement: 'contact' })}
												onauxclick={(event) => trackLinkActivation(event, 'booking_click', { placement: 'contact' })}
											>
												{resolveLocale(contactPage.formTerminal.bookingButtonLabel, locale)}
											</a>
										</p>
									</div>
								</form>
							{:else}
								<div data-testid="contact-success" class="contact-sent">
									<p class="contact-sent-ok" tabindex="-1" bind:this={form.resultEl} data-testid="contact-sent-message">
										✓ {resolveLocale(contactPage.success.sent, locale)}
									</p>
									<p>{successReplyTime}</p>
									<p>
										{#each form.meanwhileParts() as part}{#if part.href}<a class="contact-inline-target" href={part.href}>{part.text}</a>{:else}{part.text}{/if}{/each}
									</p>
									<Button variant="ghost" onclick={form.reset} data-testid="contact-reset" class="mt-4 min-h-11 self-start px-4 font-mono text-caption">
										{resolveLocale(contactPage.success.resetLabel, locale)}
									</Button>
								</div>
							{/if}
						</div>
					</TerminalPanel>
				</div>
			</div>
		</PageSection>
	</PageSections>

	<!-- One status region outside the busy form so "sending" is announced once. -->
	<div role="status" aria-atomic="true" class="sr-only" data-testid="contact-status">{form.announcement}</div>
</div>

<style>
	.contact-page {
		padding-block: var(--space-section-y);
	}
	.contact-content {
		min-width: 0;
		padding-inline: var(--space-page-x);
	}
	@media (--desktop-max) {
		.contact-page :global(#contact-title) {
			font-size: 2rem;
		}
	}
	/* Phones and tablets stack details before the form. */
	.contact-panels {
		display: flex;
		flex-direction: column;
		gap: var(--space-card-gap);
	}

	@media (--desktop-min) {
		.contact-page {
			margin-block-start: calc(-1 * var(--chrome-offset, 0px));
			padding-block: 0;
		}
		.contact-page :global(.contact-section) {
			display: grid;
			grid-template-columns: auto 2px minmax(0, 1fr);
		}
		/* The title sits halfway down the rail, so cap the rail where a short window would cut the title off. */
		.contact-page :global([data-slot='listing-edge-title']) {
			block-size: auto;
			max-block-size: calc(200dvh - 18rem);
		}
		.contact-content {
			padding-block-start: calc(var(--chrome-offset, 0px) + var(--space-card-gap));
			padding-block-end: var(--space-card-gap);
		}
		.contact-panels {
			display: grid;
			grid-template-columns: minmax(0, 33fr) minmax(0, 67fr);
			gap: 10px;
			align-items: stretch;
		}
	}

	.contact-term {
		font-family: var(--font-mono);
		font-size: var(--text-body);
		line-height: 1.625;
	}
	.contact-form {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.contact-required {
		font-weight: 700;
		color: var(--foreground);
	}
	.contact-fields {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	:global(.contact-field) {
		gap: 0.25rem;
	}
	:global(.contact-field label) {
		font-size: var(--text-caption);
		font-weight: 400;
		color: var(--primary);
	}
	.contact-hint {
		font-size: var(--text-caption);
		color: var(--secondary-foreground);
	}
	/* Labelled-field boundary (--input) and 44px minimum at 16px so phones never zoom. */
	:global(.contact-field .contact-input) {
		display: block;
		width: 100%;
		min-height: var(--size-tap-min);
		padding: 0.75rem 1rem;
		border: 1px solid var(--input);
		border-radius: var(--radius-sm);
		background: var(--background);
		color: var(--foreground);
		caret-color: var(--primary);
		font-family: var(--font-mono);
		font-size: 1rem;
		line-height: 1.625;
		scroll-margin-top: calc(var(--nav-clearance, 5.5rem) + 2rem);
		scroll-margin-bottom: 100px;
		transition: border-color var(--duration-fast) var(--ease-default);
	}
	:global(.contact-field .contact-input::placeholder) {
		color: var(--muted-foreground);
		opacity: 1;
	}
	:global(.contact-field textarea.contact-input) {
		resize: none;
	}
	:global(.contact-field .contact-input[aria-invalid='true']) {
		border-color: var(--destructive);
	}
	.contact-box {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--destructive);
		border-radius: var(--radius-sm);
		font-size: var(--text-caption);
		color: var(--destructive);
		scroll-margin-top: calc(var(--nav-clearance, 5.5rem) + 1rem);
	}
	.contact-summary-list {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0.25rem 0 0;
		padding: 0;
		list-style: none;
	}
	.contact-summary-list a {
		display: flex;
		align-items: center;
		min-height: var(--size-tap-min);
		padding: 0.5rem 0.25rem;
		color: var(--destructive);
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.contact-box a,
	.contact-sent a {
		color: var(--primary);
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.contact-summary-list a {
		color: var(--destructive);
	}
	.contact-inline-target {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-block-size: var(--size-tap-min);
		min-inline-size: var(--size-tap-min);
		vertical-align: middle;
	}
	.contact-book {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.25rem;
		font-size: var(--text-caption);
	}
	.contact-book-prompt {
		color: var(--secondary-foreground);
	}
	.contact-book a {
		display: inline-flex;
		align-items: center;
		min-height: var(--size-tap-min);
		padding: calc(0.125rem - 1px) calc(0.25rem - 1px);
		color: var(--primary);
		text-decoration: none;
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
	.contact-sent {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: var(--text-small);
		color: var(--secondary-foreground);
	}
	.contact-sent-ok {
		color: var(--success);
		scroll-margin-top: calc(var(--nav-clearance, 5.5rem) + 1rem);
	}
</style>
