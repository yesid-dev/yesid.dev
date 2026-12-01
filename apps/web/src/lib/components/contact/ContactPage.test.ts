import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/svelte';
import { tick } from 'svelte';

const analyticsMocks = vi.hoisted(() => ({
	trackAnalyticsEvent: vi.fn(),
}));

vi.mock('#lib/analytics/client.ts', () => analyticsMocks);

import ContactPage from './ContactPage.svelte';
import type { ContactContent } from '#lib/types.ts';
import { persisted } from '@yesid/ui/state';

const contactContent: ContactContent = {
	pageTitle: { en: 'Contact fixture' },
	stationLabel: { en: 'Fixture station' },
	sendErrorMessage: { en: 'Fixture delivery failed' },
	web3formsKey: 'fixture-key',
	infoTerminal: {
		title: 'Fixture info', command: '$ info',
		location: { en: 'A city' }, responseTime: {
			en: 'I usually reply within one business day.',
			fr: 'Je réponds habituellement dans un délai d’un jour ouvrable.',
			es: 'Normalmente respondo en un día hábil.',
		}, languages: { en: 'EN FR ES' },
		bestFit: [{ en: 'A supplied need' }],
		sectionLabels: {
			location: { en: 'Place' }, connect: { en: 'Channels', fr: 'ME JOINDRE', es: 'CONECTA' },
			languages: { en: 'Languages' }, bestFit: { en: 'Needs' },
		},
	},
	formTerminal: {
		requiredGuidance: { en: 'guidance' },
		noScript: { en: 'no script' },
		title: 'Fixture form', command: '$ contact', heading: { en: 'Send a message' }, commandOutput: { en: 'Ready' },
		fields: {
			name: { label: { en: 'name' }, placeholder: { en: 'Your name' } },
			email: { label: { en: 'email' }, placeholder: { en: 'Your email' } },
			message: { label: { en: 'message' }, placeholder: { en: 'Your note' } },
		},
		submitLabel: { en: 'Send' }, bookingPrompt: { en: 'Talk instead?' }, bookingButtonLabel: { en: 'Book' },
	},
	validation: {
		required: { en: '{field} is required' }, invalidEmail: { en: 'Invalid email format' }, errorSummary: { en: '{count} errors' },
	},
	success: {
		command: { en: '~ $ send' }, validating: { en: 'Checking' }, sending: { en: 'Sending' }, sent: { en: 'Delivered' },
		responseTime: {
			en: 'I usually reply within one business day.',
			fr: 'Je réponds habituellement dans un délai d’un jour ouvrable.',
			es: 'Normalmente respondo en un día hábil.',
		}, meanwhile: { en: 'Visit {work} and {blog}.', fr: 'En attendant, jetez un œil à mes {work} ou à mon {blog}' },
		resetLabel: { en: 'Send another' }, fieldOk: { en: 'OK' }, workLinkLabel: { en: 'work' }, blogLinkLabel: { en: 'blog' },
	},
	socials: [
		{ label: { en: 'Calendar' }, href: 'https://cal.com/fixture', icon: 'calendar' },
		{ label: { en: 'Email' }, href: 'mailto:fixture@example.com', icon: 'email' },
		{ label: { en: 'GitHub' }, href: 'https://github.com/fixture', icon: 'github' },
		{ label: { en: 'LinkedIn' }, href: 'https://linkedin.com/in/fixture', icon: 'linkedin' },
	],
};

const localeCtx = (locale: 'fr' | 'es') => new Map([[Symbol.for('@yesid/ui/locale'), () => locale]]);

let originalFetch: typeof fetch;
beforeEach(() => {
	originalFetch = globalThis.fetch;
	analyticsMocks.trackAnalyticsEvent.mockClear();
	persisted('contact-name', '').value = '';
	persisted('contact-email', '').value = '';
	persisted('contact-message', '').value = '';
	persisted('contact-success', false).value = false;
});
afterEach(() => {
	globalThis.fetch = originalFetch;
	vi.useRealTimers();
});

async function typeInto(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
	el.value = value;
	await fireEvent.input(el);
	await tick();
	await tick();
}

async function fillForm(name = 'Test User', email = 'test@example.com', message = 'Hello there') {
	for (const [label, value] of [[/^name/i, name], [/^email/i, email], [/^message/i, message]] as const) {
		await typeInto(screen.getByLabelText(label) as HTMLInputElement | HTMLTextAreaElement, value);
	}
}

async function submitForm(submitBtn: HTMLElement) {
	const form = submitBtn.closest('form') as HTMLFormElement;
	await fireEvent.submit(form);
	await tick();
}

async function clickWithoutNavigating(link: HTMLElement) {
	const preventNavigation = (event: Event) => event.preventDefault();
	link.addEventListener('click', preventNavigation);
	try {
		await fireEvent.click(link);
	} finally {
		link.removeEventListener('click', preventNavigation);
	}
}

describe('ContactPage layout and details', () => {
	it('gives the Contact section one rail heading containing info panel before form panel', () => {
		const { container } = render(ContactPage, { props: { contactPage: contactContent } });
		expect(screen.getByTestId('page-contact')).toBeTruthy();
		expect(screen.queryByText('Fixture station')).toBeNull();

		const headings = screen.getAllByRole('heading', { level: 1 });
		expect(headings).toHaveLength(1);
		expect(headings[0]).toHaveTextContent('Contact fixture.');
		expect(headings[0]).toHaveAttribute('id', 'contact-title');
		const rail = headings[0].closest('[data-slot="rail-title"]');
		expect(rail).toHaveAttribute('data-side', 'left');
		expect(headings[0].querySelector('[data-slot="rail-title-dot"]')).toHaveAttribute('aria-hidden', 'true');

		const section = container.querySelector('[data-slot="page-section"]');
		const info = screen.getByTestId('contact-info-terminal');
		const form = screen.getByTestId('contact-form-terminal');
		expect(section).toHaveAttribute('aria-labelledby', 'contact-title');
		expect(section).toContainElement(info);
		expect(section).toContainElement(form);
		expect(info.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('uses solid terminal rules without extra dividers, pretend commands, or resize handle', () => {
		const { container } = render(ContactPage, { props: { contactPage: contactContent } });
		for (const id of ['contact-info-terminal', 'contact-form-terminal']) {
			const panel = screen.getByTestId(id);
			const titlebar = panel.querySelector('.terminal-titlebar') as HTMLElement;
			expect(panel).toHaveClass('terminal-rule-line');
			expect(titlebar.nextElementSibling).toHaveClass('terminal-body');
			expect(panel.querySelectorAll('.terminal-rule')).toHaveLength(0);
		}
		expect(container.querySelectorAll('[data-slot="page-section"]')).toHaveLength(1);
		expect(container.querySelector('[data-slot="page-section-boundary"]')).toBeNull();

		const text = container.textContent ?? '';
		for (const slop of ['$ info', '$ contact', 'Ready', '~ $']) expect(text).not.toContain(slop);
		expect(text).not.toMatch(/(^|\s)~(\s|$)/);
		expect(container.querySelector('[data-slot="resizable-handle"], [data-pane-resizer], .contact-resize-handle')).toBeNull();
		expect(screen.getByTestId('contact-info-terminal')).toHaveTextContent('Fixture info');
		expect(screen.getByTestId('contact-form-terminal')).toHaveTextContent('Fixture form');
	});

	it.each([
		['en', undefined, 'I usually reply within one business day.'],
		['fr', () => localeCtx('fr'), 'Je réponds habituellement dans un délai d’un jour ouvrable.'],
		['es', () => localeCtx('es'), 'Normalmente respondo en un día hábil.'],
	] as const)('states the reply time in %s from the CMS value', (_locale, context, reply) => {
		const { container } = render(ContactPage, {
			props: { contactPage: contactContent },
			...(context ? { context: context() } : {}),
		});
		expect(screen.getByTestId('contact-reply-time')).toHaveTextContent(reply);
		expect(container.textContent).not.toContain('~24h');
	});

	it('labels Connect in French and renders supplied best-fit items or hides when empty', () => {
		render(ContactPage, { props: { contactPage: contactContent }, context: localeCtx('fr') });
		expect(screen.getByTestId('contact-connect-label')).toHaveTextContent('ME JOINDRE');
		expect(screen.getByRole('heading', { level: 2, name: 'ME JOINDRE' })).toBeInTheDocument();

		const { bestFit: _bestFit, ...restInfo } = contactContent.infoTerminal;
		const view = render(ContactPage, {
			props: { contactPage: { ...contactContent, infoTerminal: restInfo } },
		});
		expect(within(view.container).queryByTestId('contact-best-fit')).toBeNull();
	});

	it.each([
		['en', 'Fixture needs', 'A changed brief'],
		['fr', 'Besoins témoins', 'Un autre mandat'],
		['es', 'Necesidades', 'Un encargo distinto'],
	])('renders supplied best-fit labels and items in %s', (locale, label, item) => {
		const supplied = {
			...contactContent,
			infoTerminal: {
				...contactContent.infoTerminal,
				sectionLabels: {
					...contactContent.infoTerminal.sectionLabels,
					bestFit: { en: 'Fixture needs', fr: 'Besoins témoins', es: 'Necesidades' },
				},
				bestFit: [{ en: 'A changed brief', fr: 'Un autre mandat', es: 'Un encargo distinto' }],
			},
		};
		render(ContactPage, {
			props: { contactPage: supplied },
			context: new Map([[Symbol.for('@yesid/ui/locale'), () => locale]]),
		});
		const section = screen.getByTestId('contact-best-fit');
		expect(section).toHaveTextContent(label);
		expect(section).toHaveTextContent(item);
	});

	it('renders social channels, extra CMS channels, and booking link correctly', () => {
		render(ContactPage, {
			props: {
				contactPage: {
					...contactContent,
					socials: [
						...contactContent.socials,
						{ label: { en: 'Mastodon' }, href: 'https://mastodon.social/@mgkdante', icon: 'mastodon' },
					],
				},
			},
		});
		expect(screen.getByTestId('contact-social-email').getAttribute('href')).toMatch(/^mailto:/);
		const github = screen.getByTestId('contact-social-github');
		expect(github).toHaveTextContent('GitHub');
		expect(github).not.toHaveTextContent('github.com/fixture');
		expect(github).toHaveAttribute('href', 'https://github.com/fixture');
		expect(github).toHaveAttribute('target', '_blank');
		expect(screen.getByRole('link', { name: 'Mastodon' })).toHaveAttribute('href', 'https://mastodon.social/@mgkdante');
		const book = screen.getByTestId('contact-booking-link');
		expect(book).toHaveAttribute('href', 'https://cal.com/fixture');
		expect(book).toHaveAttribute('target', '_blank');
	});
});

describe('ContactPage form validation, submission, and focus', () => {
	it('starts empty and ready with accessible labels and message hint above textarea', () => {
		render(ContactPage, { props: { contactPage: contactContent } });
		const fields = screen.getAllByRole('textbox') as (HTMLInputElement | HTMLTextAreaElement)[];
		expect(fields).toHaveLength(3);
		expect(new Set(fields.map((f) => f.id)).size).toBe(3);
		for (const field of fields) {
			expect(field).toHaveValue('');
			expect(field).not.toHaveAttribute('aria-invalid');
			expect(field).toBeRequired();
			expect(field.tagName).toBe(field.name === 'message' ? 'TEXTAREA' : 'INPUT');
			expect(field).toHaveAttribute('data-handoff-focus', `contact-${field.name}`);
		}
		const message = screen.getByRole('textbox', { name: 'message:' });
		const hint = screen.getByText('Your note');
		expect(hint.tagName).toBe('P');
		expect(hint.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(message).not.toHaveAttribute('placeholder');
		expect(message).toHaveAccessibleDescription('guidance Your note');
		expect(screen.getByRole('textbox', { name: 'name:' })).toHaveAccessibleDescription('guidance');
		expect(screen.getByTestId('contact-submit')).toBeEnabled();
	});

	it('puts error summary before fields, focuses it, links to each field, and describes errors', async () => {
		render(ContactPage, { props: { contactPage: contactContent } });
		await submitForm(screen.getByTestId('contact-submit'));
		const summary = await screen.findByTestId('contact-error-summary');
		await waitFor(() => expect(document.activeElement).toBe(summary));
		expect(summary).toHaveAttribute('role', 'group');
		expect(summary).toHaveAccessibleName('3 errors');

		const name = screen.getByRole('textbox', { name: 'name:' });
		expect(summary.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		const links = within(summary).getAllByRole('link');
		expect(links.map((l) => l.getAttribute('href'))).toEqual([
			'#contact-field-name',
			'#contact-field-email',
			'#contact-field-message',
		]);
		for (const [index, label] of ['name:', 'email:', 'message:'].entries()) {
			await fireEvent.click(links[index]);
			expect(document.activeElement).toBe(screen.getByRole('textbox', { name: label }));
		}
		for (const field of screen.getAllByRole('textbox') as (HTMLInputElement | HTMLTextAreaElement)[]) {
			expect(field).toHaveAttribute('aria-invalid', 'true');
			expect(document.getElementById(`${field.id}-error`)).toHaveTextContent(/^✗ /);
			const hint = field.name === 'message' ? ` ${contactContent.formTerminal.fields.message.placeholder.en}` : '';
			const labelText = contactContent.formTerminal.fields[field.name as 'name' | 'email' | 'message'].label.en;
			expect(field).toHaveAccessibleDescription(
				`${contactContent.formTerminal.requiredGuidance.en}${hint} ✗ ${contactContent.validation.required.en.replace('{field}', labelText)}`,
			);
		}
		expect(analyticsMocks.trackAnalyticsEvent).not.toHaveBeenCalled();
	});

	it('uses CMS-localized field labels in validation errors', async () => {
		const labeled = {
			...contactContent,
			formTerminal: {
				...contactContent.formTerminal,
				fields: {
					name: { ...contactContent.formTerminal.fields.name, label: { en: 'full name' } },
					email: { ...contactContent.formTerminal.fields.email, label: { en: 'email address' } },
					message: { ...contactContent.formTerminal.fields.message, label: { en: 'project note' } },
				},
			},
			validation: { ...contactContent.validation, required: { en: 'Missing {field}' } },
		} satisfies ContactContent;
		render(ContactPage, { props: { contactPage: labeled } });
		await submitForm(screen.getByTestId('contact-submit'));
		expect(screen.getAllByText(/Missing full name/i).length).toBeGreaterThanOrEqual(1);
		expect(screen.getAllByText(/Missing email address/i).length).toBeGreaterThanOrEqual(1);
		expect(screen.getAllByText(/Missing project note/i).length).toBeGreaterThanOrEqual(1);
	});

	it('flags malformed email, then sends once fixed', async () => {
		render(ContactPage, { props: { contactPage: contactContent } });
		await fillForm('Test', 'not-an-email', 'Hello');
		await submitForm(screen.getByTestId('contact-submit'));
		const email = screen.getByRole('textbox', { name: 'email:' });
		expect(email).toHaveAttribute('aria-invalid', 'true');
		expect(document.getElementById(`${email.id}-error`)).toHaveTextContent('✗ Invalid email format');
		expect(screen.getByRole('textbox', { name: 'name:' })).not.toHaveAttribute('aria-invalid');
		expect(within(screen.getByTestId('contact-error-summary')).getAllByRole('link')).toHaveLength(1);
		expect(analyticsMocks.trackAnalyticsEvent).not.toHaveBeenCalled();

		globalThis.fetch = vi.fn(async () => Response.json({ success: true })) as typeof globalThis.fetch;
		await typeInto(email as HTMLInputElement, 'reader@example.com');
		await submitForm(screen.getByTestId('contact-submit'));
		await waitFor(() => expect(screen.getByTestId('contact-success')).toBeInTheDocument());
	});

	it('holds focus on a busy button while sending, blocks double submit, and completes cleanly', async () => {
		let resolveFetch!: (v: unknown) => void;
		globalThis.fetch = vi.fn().mockReturnValue(
			new Promise((resolve) => { resolveFetch = resolve; }),
		) as typeof globalThis.fetch;

		render(ContactPage, { props: { contactPage: contactContent } });
		await fillForm();

		const submit = screen.getByTestId('contact-submit') as HTMLButtonElement;
		submit.focus();
		await submitForm(submit);

		expect(submit.disabled).toBe(false);
		expect(submit).toHaveAttribute('aria-disabled', 'true');
		expect(submit).toHaveTextContent('Sending');
		expect(document.activeElement).toBe(submit);
		expect(submit.closest('form')).toHaveAttribute('aria-busy', 'true');
		for (const field of screen.getAllByRole('textbox')) expect(field).toHaveAttribute('readonly');
		expect(screen.getByTestId('contact-status')).toHaveTextContent('Sending');
		expect(within(screen.getByTestId('contact-form-terminal')).getAllByText('Sending')).toHaveLength(1);

		const web3formsCalls = () =>
			(globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((call) =>
				String(call[0]).includes('web3forms'),
			).length;
		expect(web3formsCalls()).toBe(1);
		await submitForm(submit);
		expect(web3formsCalls()).toBe(1);

		resolveFetch({ ok: true, json: async () => ({ success: true }) });
		await waitFor(() => expect(screen.getByTestId('contact-success')).toBeInTheDocument());
		expect(analyticsMocks.trackAnalyticsEvent.mock.calls).toEqual([['contact_form_success']]);
	});

	it('aborts an in-flight submit request on unmount', async () => {
		let capturedSignal: AbortSignal | undefined;
		globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
			if (!String(input).includes('web3forms')) return Response.json(null);
			capturedSignal = init?.signal ?? undefined;
			return new Promise<Response>(() => {});
		}) as typeof globalThis.fetch;

		const view = render(ContactPage, { props: { contactPage: contactContent } });
		await fillForm();
		await submitForm(screen.getByTestId('contact-submit'));
		expect(capturedSignal?.aborted).toBe(false);
		view.unmount();
		expect(capturedSignal?.aborted).toBe(true);
		expect(analyticsMocks.trackAnalyticsEvent).not.toHaveBeenCalled();
	});

	it.each(['response failure', 'request rejection'])('tracks an error and keeps draft with mailto link after %s', async (failure) => {
		let attempts = 0;
		globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
			if (!String(input).includes('web3forms')) return Response.json(null);
			attempts++;
			if (attempts > 1) return Response.json({ success: true });
			if (failure === 'request rejection') throw new Error('offline');
			return Response.json({ success: false });
		}) as typeof globalThis.fetch;
		const failing = {
			...contactContent,
			sendErrorMessage: { en: 'Not sent. Try again or email contact@yesid.dev.' },
		} satisfies ContactContent;
		render(ContactPage, { props: { contactPage: failing } });
		await fillForm('Visitor', 'visitor@example.com', 'Keep me');
		await submitForm(screen.getByTestId('contact-submit'));

		const failureBox = await screen.findByTestId('contact-send-error');
		await waitFor(() => expect(document.activeElement).toBe(failureBox));
		expect(failureBox).toHaveTextContent('✗ Not sent. Try again or email contact@yesid.dev.');
		expect(within(failureBox).getByRole('link', { name: 'contact@yesid.dev' })).toHaveAttribute('href', 'mailto:contact@yesid.dev');
		expect(screen.getByRole('textbox', { name: 'message:' })).toHaveValue('Keep me');
		expect(analyticsMocks.trackAnalyticsEvent.mock.calls).toEqual([['contact_form_error']]);

		await submitForm(screen.getByTestId('contact-submit'));
		await waitFor(() => expect(screen.getByTestId('contact-success')).toBeInTheDocument());
		expect(attempts).toBe(2);
	});

	it('recovers a stalled 15s send, preserves draft, and lets the visitor retry', async () => {
		let attempts = 0;
		globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
			if (!String(input).includes('web3forms')) return Response.json(null);
			attempts++;
			if (attempts > 1) return Response.json({ success: true });
			return new Promise<Response>((_, reject) => {
				init?.signal?.addEventListener('abort', () => reject(new DOMException('Timed out', 'AbortError')), { once: true });
			});
		}) as typeof globalThis.fetch;

		render(ContactPage, { props: { contactPage: contactContent } });
		await fillForm('Visitor', 'visitor@example.com', 'Please keep this draft.');
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const submit = screen.getByTestId('contact-submit') as HTMLButtonElement;
		await submitForm(submit);
		expect(submit).toHaveAttribute('aria-disabled', 'true');
		await vi.advanceTimersByTimeAsync(15_000);
		await tick();

		expect(submit).not.toHaveAttribute('aria-disabled');
		expect(screen.getByTestId('contact-send-error')).toHaveTextContent('✗ Fixture delivery failed');
		expect(screen.getByLabelText(/^message/i)).toHaveValue('Please keep this draft.');

		await submitForm(submit);
		await vi.advanceTimersByTimeAsync(1500);
		await tick();
		expect(screen.getByTestId('contact-success')).toBeInTheDocument();
		expect(analyticsMocks.trackAnalyticsEvent.mock.calls).toEqual([['contact_form_error'], ['contact_form_success']]);
	});

	it('shows success with localized links, focuses it, clears draft, and resets focus to name', async () => {
		globalThis.fetch = vi.fn(async () => Response.json({ success: true })) as typeof globalThis.fetch;
		const linkedContact = {
			...contactContent,
			success: {
				...contactContent.success,
				meanwhile: { en: 'Meanwhile, check {work} and {blog}.' },
				workLinkLabel: { en: 'services' },
				blogLinkLabel: { en: 'journal' },
			},
		} satisfies ContactContent;

		render(ContactPage, { props: { contactPage: linkedContact } });
		await fillForm();
		await submitForm(screen.getByTestId('contact-submit'));

		const result = await screen.findByTestId('contact-sent-message');
		await waitFor(() => expect(document.activeElement).toBe(result));
		expect(result).toHaveTextContent('✓ Delivered');
		const success = screen.getByTestId('contact-success');
		expect(success).toHaveTextContent('I usually reply within one business day.');
		for (const slop of ['~ $ send', 'Checking', 'OK']) expect(success.textContent).not.toContain(slop);
		expect(within(success).getAllByRole('link').map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
			['services', '/services'],
			['journal', '/blog'],
		]);
		expect(screen.getByTestId('contact-status').textContent).toBe('');
		for (const key of ['contact-name', 'contact-email', 'contact-message']) expect(persisted(key, 'x').value).toBe('');
		expect(persisted('contact-success', false).value).toBe(true);

		await fireEvent.click(within(success).getByRole('button', { name: 'Send another' }));
		await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'name:' })));
		expect(persisted('contact-success', true).value).toBe(false);
		for (const field of screen.getAllByRole('textbox')) expect(field).toHaveValue('');
	});
});

describe('ContactPage analytics, weather, and remount persistence', () => {
	it.each(['contact-social-calendar', 'contact-booking-link'])('tracks booking_click for %s', async (testId) => {
		render(ContactPage, { props: { contactPage: contactContent } });
		await clickWithoutNavigating(screen.getByTestId(testId));
		expect(analyticsMocks.trackAnalyticsEvent.mock.calls).toEqual([['booking_click', { placement: 'contact' }]]);
	});

	it.each([
		['email', 'mailto:contact@yesid.dev'],
		['phone', 'tel:+12025550100'],
		['whatsapp', 'https://wa.me/12025550100'],
	])('tracks direct_contact_click for %s', async (icon, href) => {
		render(ContactPage, {
			props: { contactPage: { ...contactContent, socials: [{ label: { en: icon }, href, icon }] } },
		});
		await clickWithoutNavigating(screen.getByTestId(`contact-social-${icon}`));
		expect(analyticsMocks.trackAnalyticsEvent.mock.calls).toEqual([
			['direct_contact_click', { placement: 'contact', channel: icon }],
		]);
	});

	it.each([
		['github', 'https://github.com/mgkdante'],
		['linkedin', 'https://www.linkedin.com/in/otaloray/'],
		['cal-link-without-calendar-icon', 'https://cal.com/yesid-dev'],
		['ordinary-https', 'https://example.com/contact'],
		['insecure-whatsapp', 'http://wa.me/12025550100'],
		['spoofed-whatsapp', 'https://wa.me.evil.example/12025550100'],
		['malformed', 'not a url'],
	])('does not track ineligible channel %s', async (icon, href) => {
		render(ContactPage, {
			props: { contactPage: { ...contactContent, socials: [{ label: { en: icon }, href, icon }] } },
		});
		await clickWithoutNavigating(screen.getByTestId(`contact-social-${icon}`));
		expect(analyticsMocks.trackAnalyticsEvent).not.toHaveBeenCalled();
	});

	it('displays weather, handles null weather, and refreshes from /api/weather with locale', async () => {
		const empty = render(ContactPage, { props: { contactPage: contactContent, weather: null } });
		expect(within(empty.container).queryByText(/°C/)).toBeNull();
		empty.unmount();

		globalThis.fetch = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ temp: 99, condition: 'fresh breeze', icon: '01d' }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
			}),
		) as typeof globalThis.fetch;
		const enView = render(ContactPage, {
			props: { contactPage: contactContent, weather: { temp: 12, condition: 'partly cloudy', icon: '02d' } },
		});
		await waitFor(() => expect(screen.getByText(/99°C/)).toBeInTheDocument());
		expect(globalThis.fetch).toHaveBeenCalledWith('/api/weather');
		enView.unmount();

		globalThis.fetch = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ temp: 99, condition: 'brise fraîche', icon: '01d' }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
			}),
		) as typeof globalThis.fetch;
		const frView = render(ContactPage, {
			props: { contactPage: contactContent, weather: { temp: 12, condition: 'partly cloudy', icon: '02d' } },
			context: localeCtx('fr'),
		});
		await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/weather?lang=fr'));
		frView.unmount();

		globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline')) as typeof globalThis.fetch;
		render(ContactPage, {
			props: { contactPage: contactContent, weather: { temp: 12, condition: 'partly cloudy', icon: '02d' } },
		});
		await new Promise((r) => setTimeout(r, 20));
		expect(screen.getByText(/12°C/)).toBeInTheDocument();
	});

	it('restores a half-typed draft and persisted success state across remounts without stealing focus', async () => {
		const first = render(ContactPage, { props: { contactPage: contactContent } });
		await typeInto(screen.getByLabelText(/^message/i) as HTMLTextAreaElement, 'carry me across the switch');
		first.unmount();

		const second = render(ContactPage, { props: { contactPage: contactContent } });
		await tick();
		expect((screen.getByLabelText(/^message/i) as HTMLTextAreaElement).value).toBe('carry me across the switch');
		second.unmount();

		persisted('contact-success', false).value = true;
		render(ContactPage, {
			props: {
				contactPage: {
					...contactContent,
					success: {
						...contactContent.success,
						meanwhile: { en: 'x', fr: 'En attendant, jetez un œil à mes {work} ou à mon {blog}' },
						workLinkLabel: { en: 'work', fr: 'services' },
						blogLinkLabel: { en: 'blog', fr: 'blogue' },
					},
				},
			},
			context: localeCtx('fr'),
		});
		await tick();
		const success = screen.getByTestId('contact-success');
		expect(success).toHaveTextContent('En attendant, jetez un œil à mes services ou à mon blogue');
		expect(document.activeElement).toBe(document.body);
		await fireEvent.click(within(success).getByRole('button'));
		expect(persisted('contact-success', true).value).toBe(false);
	});
});
