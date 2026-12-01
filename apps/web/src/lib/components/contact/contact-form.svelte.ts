import { tick } from 'svelte';
import { persisted } from '@yesid/ui/state';
import { sitePageLabels } from '#lib/content/site-page-labels.ts';
import { trackAnalyticsEvent } from '#lib/analytics/client.ts';
import type { ContactContent, Locale } from '#lib/types.ts';
import { fillTemplate } from '#lib/utils/labels.ts';
import { resolveLocale } from '#lib/utils/locale.ts';
import { localizeHref } from '#lib/utils/locale-routing.ts';

export type ContactFieldKey = 'name' | 'email' | 'message';

export interface ContactFormOptions {
	readonly getContactPage: () => ContactContent;
	readonly locale: Locale;
	readonly contactEmail: string;
}

export function createContactForm({ getContactPage, locale, contactEmail }: ContactFormOptions) {
	// Tab-scoped draft values survive locale switches and reloads.
	const name = persisted<string>('contact-name', '');
	const email = persisted<string>('contact-email', '');
	const message = persisted<string>('contact-message', '');
	const wasSuccessful = persisted<boolean>('contact-success', false);

	const fields = [
		{ key: 'name', state: name },
		{ key: 'email', state: email },
		{ key: 'message', state: message },
	] as const;

	let errors = $state<Partial<Record<ContactFieldKey, string>>>({});
	let sendFailed = $state(false);
	let sending = $state(false);
	let announcement = $state('');

	let summaryEl = $state<HTMLElement>();
	let failureEl = $state<HTMLElement>();
	let resultEl = $state<HTMLElement>();

	let destroyed = false;
	let activeController: AbortController | null = null;
	let activeTimeout: ReturnType<typeof setTimeout> | null = null;

	const showSuccess = $derived(wasSuccessful.value);
	const errorCount = $derived(Object.keys(errors).length);

	const fieldId = (key: ContactFieldKey) => `contact-field-${key}`;

	function fieldLabel(field: ContactFieldKey): string {
		return resolveLocale(getContactPage().formTerminal.fields[field].label, locale);
	}

	function validate(): boolean {
		const page = getContactPage();
		const next: Partial<Record<ContactFieldKey, string>> = {};
		const required = resolveLocale(page.validation.required, locale);
		if (!name.value.trim()) next.name = required.replace('{field}', fieldLabel('name'));
		if (!email.value.trim()) next.email = required.replace('{field}', fieldLabel('email'));
		else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
			next.email = resolveLocale(page.validation.invalidEmail, locale);
		}
		if (!message.value.trim()) next.message = required.replace('{field}', fieldLabel('message'));
		errors = next;
		return Object.keys(next).length === 0;
	}

	function clearInFlight(): void {
		if (activeTimeout !== null) {
			clearTimeout(activeTimeout);
			activeTimeout = null;
		}
		activeController = null;
	}

	function failSend(): void {
		if (destroyed) return;
		sending = false;
		announcement = '';
		sendFailed = true;
		trackAnalyticsEvent('contact_form_error');
		void tick().then(() => {
			if (!destroyed) failureEl?.focus();
		});
	}

	async function submit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (sending) return;
		sendFailed = false;
		announcement = '';
		if (!validate()) {
			await tick();
			summaryEl?.focus();
			return;
		}

		const page = getContactPage();
		sending = true;
		announcement = resolveLocale(page.success.sending, locale);

		const controller = new AbortController();
		activeController = controller;
		activeTimeout = setTimeout(() => controller.abort(), 15_000);
		try {
			const res = await fetch('https://api.web3forms.com/submit', {
				method: 'POST',
				signal: controller.signal,
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					access_key: page.web3formsKey,
					subject: fillTemplate(
						resolveLocale(sitePageLabels.email.contactSubjectTemplate, locale) ||
							'New contact from {name} via yesid.dev',
						{ name: name.value },
					),
					from_name: name.value,
					email: email.value,
					message: message.value,
				}),
			});
			if (destroyed) return;
			const result = await res.json();
			if (destroyed) return;
			if (!res.ok || !result.success) return failSend();
		} catch {
			if (destroyed) return;
			return failSend();
		} finally {
			clearInFlight();
		}

		if (destroyed) return;
		trackAnalyticsEvent('contact_form_success');
		sending = false;
		announcement = '';
		name.value = '';
		email.value = '';
		message.value = '';
		wasSuccessful.value = true;
		await tick();
		if (!destroyed) resultEl?.focus();
	}

	async function reset(): Promise<void> {
		name.value = '';
		email.value = '';
		message.value = '';
		wasSuccessful.value = false;
		errors = {};
		sendFailed = false;
		announcement = '';
		await tick();
		document.getElementById(fieldId('name'))?.focus();
	}

	function focusField(event: MouseEvent, key: ContactFieldKey): void {
		event.preventDefault();
		document.getElementById(fieldId(key))?.focus();
	}

	/** Splits a CMS template on its {work} and {blog} slots so links render without raw HTML. */
	function meanwhileParts(): { text: string; href?: string }[] {
		const page = getContactPage();
		const template = resolveLocale(page.success.meanwhile, locale);
		const workLinkLabel = resolveLocale(page.success.workLinkLabel, locale);
		const blogLinkLabel = resolveLocale(page.success.blogLinkLabel, locale);
		return template
			.split(/(\{work\}|\{blog\})/)
			.filter((part) => part !== '')
			.map((part) =>
				part === '{work}'
					? { text: workLinkLabel, href: localizeHref('/services', locale) }
					: part === '{blog}'
						? { text: blogLinkLabel, href: localizeHref('/blog', locale) }
						: { text: part },
			);
	}

	const failureParts = $derived.by(() => {
		const messageText = resolveLocale(getContactPage().sendErrorMessage, locale);
		const at = messageText.indexOf(contactEmail);
		return at < 0
			? { before: messageText, after: '', linked: false }
			: {
					before: messageText.slice(0, at),
					after: messageText.slice(at + contactEmail.length),
					linked: true,
				};
	});

	function destroy(): void {
		destroyed = true;
		if (activeTimeout !== null) {
			clearTimeout(activeTimeout);
			activeTimeout = null;
		}
		activeController?.abort();
		activeController = null;
	}

	return {
		fields,
		fieldId,
		fieldLabel,
		submit,
		reset,
		focusField,
		meanwhileParts,
		destroy,
		get errors() {
			return errors;
		},
		get errorCount() {
			return errorCount;
		},
		get sendFailed() {
			return sendFailed;
		},
		get sending() {
			return sending;
		},
		get announcement() {
			return announcement;
		},
		get showSuccess() {
			return showSuccess;
		},
		get failureParts() {
			return failureParts;
		},
		get summaryEl() {
			return summaryEl;
		},
		set summaryEl(el: HTMLElement | undefined) {
			summaryEl = el;
		},
		get failureEl() {
			return failureEl;
		},
		set failureEl(el: HTMLElement | undefined) {
			failureEl = el;
		},
		get resultEl() {
			return resultEl;
		},
		set resultEl(el: HTMLElement | undefined) {
			resultEl = el;
		},
	};
}
