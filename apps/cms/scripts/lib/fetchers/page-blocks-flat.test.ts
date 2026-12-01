import { describe, expect, it } from 'bun:test';
import { toHeroContent, toManifestoContent, toCloserContent, toAboutIntroContent } from './page-blocks-home';
import { toContactContent, toContactChannels } from './page-blocks-medium';
import { toAboutContent, toAboutLanguages } from './page-blocks-about';
import {
	HeroContentSchema, ManifestoContentSchema, CloserContentSchema,
	ContactContentSchema, AboutContentSchema,
} from '@repo/shared';

function contactFixture(en: Record<string, unknown>, fr?: Record<string, unknown>) {
	return {
		id: 1, web3forms_key: 'k',
		info_terminal_title: 'info.sh', info_terminal_command: 'cat info',
		form_terminal_title: 'form.sh', form_terminal_command: 'send',
		translations: [{
			languages_code: 'en',
			page_title: 'Contact', station_label: '04', send_error_message: 'failed',
			info_location: 'MTL', info_response_time: '24h', info_languages: 'EN · FR',
			info_section_label_location: 'LOCATION', info_section_label_connect: 'CONNECT',
			info_section_label_languages: 'LANGUAGES',
			form_command_output: 'ready', form_submit_label: 'send', form_heading: 'Send a message',
			form_required_guidance: 'All fields are required.', form_no_script: 'This form needs JavaScript.',
			booking_prompt: 'Prefer a call?', booking_button_label: 'book --intro-call →',
			form_field_name_placeholder: 'Your name', form_field_email_placeholder: 'you@x.dev',
			form_field_message_placeholder: 'What breaks?',
			validation_required: 'required', validation_invalid_email: 'bad email', validation_error_summary: 'fix {n}',
			success_command: '~ $ send', success_validating: 'validating', success_sending: 'sending', success_sent: 'sent',
			success_response_time: '24h', success_meanwhile: 'meanwhile', success_reset_label: 'reset', success_field_ok: 'ok',
			success_work_link_label: 'work', success_blog_link_label: 'blog',
			...en,
		}, ...(fr ? [{ languages_code: 'fr', ...fr }] : [])],
	};
}

describe('flat-column recomposition (go2-t1b2)', () => {
	it('hero: flat columns recompose HeroContent', () => {
		const row = {
			id: 1,
			translations: [
				{
					languages_code: 'en',
					headline_line1: 'SHIP FAST', headline_line2: "DON'T BREAK", headline_aria_suffix: 'production',
					subheadline: 'sub', subtitle: 'tit', cta_work: 'See work', cta_contact: 'Contact',
					headline_sentence: 'Websites and data tools', lead: 'Clear systems.', cta_project: 'Start a project',
					scene_name: 'Montréal metro scene', scene_open: 'Open scene', scene_close: 'Close scene',
					sql_status_held: 'Held reading.', sql_status_failure: 'Showing demo.',
					sql_prompt: 'select', sql_live_label: 'DEMO', sql_live_badge: 'LIVE', sql_col_route: 'route',
					sql_col_avg_delay: 'avg_delay_s', sql_col_vehicles: 'vehicles', sql_meta_template: '{n} rows',
					refresh_label: 'refresh', refresh_helper: 'press', refresh_helper_live: 'live press', scroll_down: 'scroll',
					stamp_demo: 'demo', stamp_refreshed: 'fresh', stamp_live_template: '{seconds}s ago',
				},
				{ languages_code: 'fr', headline_line1: 'LIVREZ VITE', scroll_down: 'défiler' },
			],
		};
		const out = toHeroContent(row);
		expect(out.headline.line1).toEqual({ en: 'SHIP FAST', fr: 'LIVREZ VITE' });
		expect(out.sqlPanel.columns.avgDelayS).toEqual({ en: 'avg_delay_s' });
		expect(out.heroAnim.scrollDown).toEqual({ en: 'scroll', fr: 'défiler' });
		expect(out.sqlPanel.stamps.liveTemplate).toEqual({ en: '{seconds}s ago' });
		expect(out.ctaWorkHref).toBe('/projects');
		expect(() => HeroContentSchema.parse(out)).not.toThrow();
	});

	it('closer: flat rows/terminal + parent href recompose CloserContent', () => {
		const row = {
			id: 1, cta_href: '/contact', rows_contact_href: '/start', rows_about_href: ' ',
			translations: [{
				languages_code: 'en',
				cta_label: 'Start a project', closing_label: 'the end',
				terminal_title: 't', terminal_city: 'MTL', terminal_encoding: 'utf8',
				terminal_destinations_label: 'dest', terminal_prompt: '>',
				rows_contact_label: 'contact', rows_contact_description: 'd', rows_contact_action: 'go',
				rows_connect_label: 'connect', rows_connect_description: 'd', rows_connect_action: 'go',
				rows_read_label: 'read', rows_read_description: 'd', rows_read_action: 'go',
				rows_about_label: 'about', rows_about_description: 'd', rows_about_action: 'go',
			}],
		};
		const out = toCloserContent(row);
		expect(out.cta).toEqual({ label: { en: 'Start a project' }, href: '/contact' });
		expect(out.rows.read).toEqual({ label: { en: 'read' }, description: { en: 'd' }, action: { en: 'go' }, href: '/blog' });
		expect([out.rows.contact.href, out.rows.about.href]).toEqual(['/start', '/about']);
		expect(() => CloserContentSchema.parse(out)).not.toThrow();
	});

	it('contact: parent terminal chrome + flat LS columns recompose ContactContent', () => {
		const row = {
			...contactFixture({
				form_field_name_label: 'name', form_field_email_label: 'email', form_field_message_label: 'message',
			}, {
				form_field_name_label: 'nom', form_field_email_label: 'courriel', form_field_message_label: 'message',
				success_work_link_label: 'services', success_blog_link_label: 'blogue',
			}),
			form_field_name_label: 'legacy-name', form_field_email_label: 'legacy-email', form_field_message_label: 'legacy-message',
		};
		const channels = [{ label: { en: 'GitHub' }, href: 'https://g', icon: 'gh' }];
		const out = toContactContent(row, channels);
		expect(out.formTerminal.fields.name).toEqual({ label: { en: 'name', fr: 'nom' }, placeholder: { en: 'Your name' } });
		expect(out.formTerminal.fields.email.label).toEqual({ en: 'email', fr: 'courriel' });
		expect(out.infoTerminal.title).toBe('info.sh');
		expect(out.success.fieldOk).toEqual({ en: 'ok' });
		expect(out.success.workLinkLabel).toEqual({ en: 'work', fr: 'services' });
		expect(out.success.blogLinkLabel).toEqual({ en: 'blog', fr: 'blogue' });
		expect(out.socials).toEqual(channels);
		// Best-fit columns absent (pre-seed / pre-promotion CMS): keys stay out
		// so LocalizedStringSchema never sees an empty en.
		expect(out.infoTerminal.bestFit).toBeUndefined();
		expect(out.infoTerminal.sectionLabels.bestFit).toBeUndefined();
		expect(() => ContactContentSchema.parse(out)).not.toThrow();
	});

	it('contact: best-fit columns recompose the optional BEST FIT section (homework #26b)', () => {
		const row = contactFixture({
			form_field_name_label: 'name', form_field_email_label: 'email', form_field_message_label: 'message',
			info_section_label_best_fit: 'BEST FIT',
			info_best_fit_1: 'Slow reports', info_best_fit_2: 'Manual data work',
		}, {
			info_section_label_best_fit: 'PROJETS IDÉAUX',
			info_best_fit_1: 'Des rapports lents',
		});
		const out = toContactContent(row, []);
		// Empty line 3 is filtered; filled lines keep their per-locale values.
		expect(out.infoTerminal.bestFit).toEqual([
			{ en: 'Slow reports', fr: 'Des rapports lents' },
			{ en: 'Manual data work' },
		]);
		expect(out.infoTerminal.sectionLabels.bestFit).toEqual({ en: 'BEST FIT', fr: 'PROJETS IDÉAUX' });
		expect(() => ContactContentSchema.parse(out)).not.toThrow();
	});

	it('contact channels: normalized rows recompose localized labels and stable order', () => {
		const out = toContactChannels([
			{
				id: 'linkedin',
				status: 'published',
				sort: 3,
				href: 'https://www.linkedin.com/in/otaloray/',
				icon: 'linkedin',
				translations: [
					{ languages_code: 'en', label: 'LinkedIn' },
					{ languages_code: 'fr', label: 'LinkedIn' },
				],
			},
			{
				id: 'draft-channel',
				status: 'draft',
				sort: 2,
				href: 'https://example.com',
				icon: 'example',
				translations: [{ languages_code: 'en', label: 'Draft' }],
			},
			{
				id: 'email',
				status: 'published',
				sort: 1,
				href: 'mailto:contact@yesid.dev',
				icon: 'email',
				translations: [
					{ languages_code: 'en', label: 'Email' },
					{ languages_code: 'fr', label: 'Courriel' },
				],
			},
			{
				id: 'phone',
				status: 'published',
				sort: 4,
				href: 'tel:+12025550100',
				icon: 'phone',
				translations: [{ languages_code: 'en', label: 'Phone' }],
			},
			{
				id: 'whatsapp',
				status: 'published',
				sort: 5,
				href: 'https://wa.me/12025550100',
				icon: 'whatsapp',
				translations: [{ languages_code: 'en', label: 'WhatsApp' }],
			},
			{
				id: 'sms',
				status: 'published',
				sort: 6,
				href: 'sms:+12025550100',
				icon: 'sms',
				translations: [{ languages_code: 'en', label: 'SMS' }],
			},
			{
				id: 'whatsapp-api',
				status: 'published',
				sort: 7,
				href: 'https://api.whatsapp.com/send?phone=12025550100',
				icon: 'whatsapp',
				translations: [{ languages_code: 'en', label: 'WhatsApp API' }],
			},
			{
				id: 'whatsapp-trailing-dot',
				status: 'published',
				sort: 8,
				href: 'https://wa.me./12025550100',
				icon: 'whatsapp',
				translations: [{ languages_code: 'en', label: 'WhatsApp trailing dot' }],
			},
			{
				id: 'whatsapp-api-trailing-dot',
				status: 'published',
				sort: 9,
				href: 'https://api.whatsapp.com./send?phone=12025550100',
				icon: 'whatsapp',
				translations: [{ languages_code: 'en', label: 'WhatsApp API trailing dot' }],
			},
		]);
		expect(out).toEqual([
			{
				label: { en: 'Email', fr: 'Courriel' },
				href: 'mailto:contact@yesid.dev',
				icon: 'email',
			},
			{
				label: { en: 'LinkedIn', fr: 'LinkedIn' },
				href: 'https://www.linkedin.com/in/otaloray/',
				icon: 'linkedin',
			},
		]);
	});

	it('contact: retired socials JSON is ignored when normalized channels are empty', () => {
		const row = {
			...contactFixture({ socials: [{ label: 'Legacy', href: 'https://legacy.example', icon: 'legacy' }] }),
			form_field_name_label: 'name', form_field_email_label: 'email', form_field_message_label: 'message',
		};
		const out = toContactContent(row, []);
		expect(out.socials).toEqual([]);
		expect(() => ContactContentSchema.parse(out)).not.toThrow();
	});

	it('about: flat identity/weather/cta + parent scalars + per-locale polaroids', () => {
		const row = {
			id: 1,
			headshot: '/img/y.jpg', weather_enabled: true,
			cta_command: 'whoami', cta_button_href: '/contact',
			cta_lines: [{ text: 'hi', color: 'muted' }],
			translations: [
				{
					languages_code: 'en',
					identity_name: 'Yesid', identity_title: 'Engineer', identity_value_prop: 'ships',
					education: [{ school: 'School', program: 'Program', icon: 'champlain' }],
					polaroids: [{ src: '/p.jpg', alt: 'me', caption: 'hi', rotate: -2 }],
					weather_city: 'Montreal', weather_heading: 'Weather', cta_heading: 'Get in touch',
					weather_clear: 'Clear', weather_partly: 'Partly cloudy', weather_cloudy: 'Cloudy',
					weather_showers: 'Showers', weather_rain: 'Rain', weather_storm: 'Storm',
					weather_snow: 'Snow', weather_mist: 'Mist', weather_drizzle: 'Drizzle',
					weather_light_snow: 'Light snow', weather_freezing_rain: 'Freezing rain', weather_fog: 'Fog',
					weather_smoke: 'Smoke', weather_haze: 'Haze', weather_dust: 'Dust', weather_sleet: 'Sleet',
					cta_button_label: 'Talk',
					stop_identity: 's1', stop_metrics: 's2', stop_testimonials: 's3', stop_process: 's4',
					stop_stack: 's5', stop_clients: 's6', stop_interests: 's7', stop_snapshots: 's8',
					stop_location: 's9', stop_next: 's10',
					label_polaroid_prev_aria: 'l2', label_polaroid_next_aria: 'l3',
					label_testimonials_carousel_aria: 'l4', label_testimonials_tab_nav_aria: 'l5',
					label_testimonials_prev_aria: 'l5a', label_testimonials_next_aria: 'l5b',
					label_testimonial_slide_aria: 'l6', label_show_testimonial_aria: 'l7',
					metrics: [{ value: '10+', label: 'projects' }],
					methodology: [], testimonials: [], interests: [
						{ id: 'transit', label: 'Transit', image: '/transit.svg', credit: 'EN credit' },
						{ id: 'manga', label: 'Manga', image: '/manga.svg', credit: ' ' },
					],
				},
				{
					languages_code: 'fr',
					identity_name: 'Yesid', polaroids: [{ alt: 'moi', caption: 'salut' }],
					education: [{ school: 'École', program: 'Programme', icon: 'champlain' }],
					weather_city: 'Montréal', weather_clear: 'Dégagé',
					interests: [{ label: 'Transport', credit: 'FR credit' }, { label: 'Manga', credit: ' ' }],
				},
				{
					languages_code: 'es',
					weather_clear: 'Despejado',
				},
			],
		};
		const languages = [
			{
				id: 'canada',
				label: { en: 'English', fr: 'Anglais' },
				image: '/images/about/languages/canada.svg',
			},
		];
		const out = toAboutContent(row, languages);
		expect(out.identity.headshot).toBe('/img/y.jpg');
		expect(out.identity.polaroids[0]?.alt).toEqual({ en: 'me', fr: 'moi' });
		expect(out.weather).toMatchObject({ city: { en: 'Montreal', fr: 'Montréal' }, enabled: true });
		expect(out.weather.conditions.clear).toEqual({ en: 'Clear', fr: 'Dégagé', es: 'Despejado' });
		expect(out.interests[0]?.credit).toEqual({ en: 'EN credit', fr: 'FR credit' });
		expect(out.interests[1]?.credit).toBeUndefined();
		expect(out.cta.command).toBe('whoami');
		expect(out.stopLabels.next).toEqual({ en: 's10' });
		expect(out.languages).toEqual([
			{
				id: 'canada',
				label: { en: 'English', fr: 'Anglais' },
				image: '/images/about/languages/canada.svg',
			},
		]);
		expect(out.education[0]?.school).toEqual({ en: 'School', fr: 'École' });
		expect(() => AboutContentSchema.parse(out)).not.toThrow();
	});

	it('about languages: normalized rows recompose localized labels and asset ids', () => {
		const out = toAboutLanguages([
			{
				id: 'canada',
				status: 'published',
				sort: 2,
				image: 'uuid-canada',
				translations: [
					{ languages_code: 'en', label: 'English' },
					{ languages_code: 'fr', label: 'Anglais' },
				],
			},
			{
				id: 'quebec',
				status: 'published',
				sort: 1,
				image: { id: 'uuid-quebec' },
				translations: [
					{ languages_code: 'en', label: 'French' },
					{ languages_code: 'fr', label: 'Français' },
				],
			},
		]);
		expect(out).toEqual([
			{
				id: 'quebec',
				label: { en: 'French', fr: 'Français' },
				image: 'uuid-quebec',
			},
			{
				id: 'canada',
				label: { en: 'English', fr: 'Anglais' },
				image: 'uuid-canada',
			},
		]);
		expect(JSON.stringify(out)).not.toContain('"flag"');
		expect(() => AboutContentSchema.shape.languages.parse(out)).not.toThrow();
	});

	it('manifesto + about-intro flat columns parse', () => {
		const m = toManifestoContent({
			id: 1, ticks: ['a'],
			translations: [{
				languages_code: 'en',
				statement_line1: 'I build', statement_line_huge: 'PIPELINES', statement_line3_part1: 'that',
				statement_line3_highlight: 'never', statement_line3_part2: 'sleep',
				terminal_user: 'yesid', terminal_command: 'make ship',
				edge_left_section_number: '002', edge_left_section_name: 'MANIFESTO', edge_left_location: 'MTL',
				edge_right_lat: '45.5', edge_right_lng: '-73.5', edge_right_src: 's', edge_right_via: 'v',
				edge_right_dst: 'd', edge_right_node: 'n', edge_right_status: 'ok',
				edge_bottom_connected: 'c', edge_bottom_line: 'l', edge_bottom_url: 'u',
				edge_bottom_version: 'v1', edge_bottom_scroll_hint: 'scroll',
				transit_arrival_label: 'arr', transit_platform_badge: 'p', transit_direction_badge: 'dir',
				pills: [{ label: 'SQL', serviceId: 'database-engineering' }],
				hidden_transit_lines: [{ name: 'x', color: '#fff' }],
			}],
		});
		expect(m.statement.lineHuge).toEqual({ en: 'PIPELINES' });
		expect(() => ManifestoContentSchema.parse(m)).not.toThrow();

		const ai = toAboutIntroContent({
			id: 1,
			translations: [{ languages_code: 'en', name: 'Yesid', title: 't', bio: 'b', more_link: 'm' }],
		});
		expect(ai).toEqual({ name: { en: 'Yesid' }, title: { en: 't' }, bio: { en: 'b' }, moreLink: { en: 'm' } });
	});
});

describe('about terminal translations', () => {
	const shared = [{ text: '> Original', color: 'orange' as const }, { text: '> Link', color: 'muted' as const }];
	it('uses each locale by position while preserving shared count, order and colours', () => {
		const out = toAboutContent({ id: 1, cta_lines: shared, translations: [
			{ languages_code: 'en', cta_lines: [{ text: '> Updated' }] },
			{ languages_code: 'fr', cta_lines: [{ text: '> Français' }, { text: '  ' }, { text: 'extra' }] },
			{ languages_code: 'es', cta_lines: [{ text: '> Español', color: 'accent' }, null] },
		] });
		expect(out.cta.lines).toEqual([
			{ text: { en: '> Updated', fr: '> Français', es: '> Español' }, color: 'orange' },
			{ text: { en: '> Link', fr: '> Link', es: '> Link' }, color: 'muted' },
		]);
	});
	it('keeps all languages on shared lines before the field is created or filled', () => {
		const out = toAboutContent({ id: 1, cta_lines: shared });
		expect(out.cta.lines).toEqual(shared.map(line => ({ ...line, text: { en: line.text, fr: line.text, es: line.text } })));
	});
	it.each([undefined, null, [], [{ text: '' }], [{ text: '  ' }], [null], [{ text: 42 }]].map(cta_lines => ({ cta_lines })))('preserves shared text for absent or blank translations: %j', ({ cta_lines }) => {
		const out = toAboutContent({ id: 1, cta_lines: shared, translations: [
			{ languages_code: 'en', cta_lines: [{ text: '> Edited English' }] },
			{ languages_code: 'fr', cta_lines }, { languages_code: 'es', cta_lines },
		] });
		expect(out.cta.lines.map(line => line.text)).toEqual([
			{ en: '> Edited English', fr: '> Original', es: '> Original' },
			{ en: '> Link', fr: '> Link', es: '> Link' },
		]);
	});
});
