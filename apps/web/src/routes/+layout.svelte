<script lang="ts">
	import '@yesid/tokens/fonts.css';
	import '#lib/styles/site.css';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import type { Component } from 'svelte';
	import Wrench from '@lucide/svelte/icons/wrench';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import Newspaper from '@lucide/svelte/icons/newspaper';
	import UserRound from '@lucide/svelte/icons/user-round';
	import Mail from '@lucide/svelte/icons/mail';
	import LogIn from '@lucide/svelte/icons/log-in';
	import MenuCatalogIcon, {
		CATALOG_ICON_SHAPES,
		type CatalogIconKey,
	} from '#lib/components/layout/menu-icons/MenuCatalogIcon.svelte';
	import { menuHref, visibleMenuItems, CLIENT_LOGIN_URL } from '#lib/navigation/menu.ts';
	import { groupMenuItems, isMenuItemCurrent, type MenuCatalogLink } from '#lib/navigation/menu-groups.ts';
	import { browser } from '$app/env';
	import { afterNavigate, beforeNavigate, onNavigate } from '$app/navigation';
	import { viewTransition } from '@yesid/motion/utils/viewTransition';
	import '@yesid/motion/ripple.css';
	import { SiteFooter, SiteHeader, SiteRoot } from '@yesid/ui/layout';
	import { syncHydratedTheme } from '#lib/components/media/media-theme.svelte.ts';
	import { createNavigationLifecycle } from '@yesid/ui/brand';
	import { localeCopy } from '#lib/locales/index.ts';
	import { Wordmark } from '@yesid/ui/brand';

	// SEO is layout-authoritative: @yesid/ui/head renders tags server-side.
	// seoHeadProps resolves the page SEO and JSON-LD for the current locale.
	import { SeoHead } from '@yesid/ui/head';
	import { startAnalytics, trackAnalyticsEvent } from '#lib/analytics/client.ts';
	import { navigationEvents, profileClickNetwork, trackLinkActivation } from '#lib/analytics/site-events.ts';
	import { siteMeta } from '#lib/content/site-meta.ts';
	import { menuItems as staticMenuItems } from '#lib/content/nav.ts';
	import { siteNavigationLabels } from '#lib/content/site-navigation-labels.ts';
	import { errorPagesById } from '#lib/content/error-pages.ts';
	import { DEFAULT_LOCALE, resolveLocale } from '#lib/utils/locale.ts';
	import { provideLocale } from '#lib/utils/locale-context.ts';
	import { delocalizePath, localizeHref } from '#lib/utils/locale-routing.ts';
	import {
		appendBrandPerLocale,
		AVAILABLE_LOCALES,
		errorTitleBody,
		languageHref,
		pageRobots,
		seoHeadProps,
	} from '#lib/seo/site.ts';
	import { attachLocaleHandoff, guardHistoryDuringTransitions } from '#lib/state/locale-handoff.svelte.ts';
	import { initScrollTriggerConfig } from '@yesid/motion/utils/gsap';
	import { initGlobalRipple } from '@yesid/motion/utils/globalRipple';
	import type { LayoutData } from './$types';
	import type { NavLink } from '@repo/shared/types';
	import type { Locale } from '#lib/types.ts';

	let { data, children }: { data: LayoutData & {
		headerLinks?: readonly NavLink[];
		footerLinks?: readonly NavLink[];
		footerServices?: readonly MenuCatalogLink[];
		menuClientProjects?: readonly MenuCatalogLink[];
		menuOwnProjects?: readonly MenuCatalogLink[];
		menuItems?: readonly NavLink[];
	}; children: import('svelte').Snippet } = $props();

	// Header slots, threaded from +layout.server.ts via the adapter.nav port.
	// Passed as props so SiteHeader/Footer don't import from $lib/content directly.
	const headerLinks = $derived(data.headerLinks ?? []);
	const footerLinks = $derived(data.footerLinks ?? []);
	const footerServices = $derived(data.footerServices ?? []);
	const menuClientProjects = $derived(data.menuClientProjects ?? []);
	const menuOwnProjects = $derived(data.menuOwnProjects ?? []);
	const menuItems = $derived(data.menuItems ?? []);

	// Error renders use the browser tab title of their own status row.
	const seo = $derived(page.error
		? { ...data.seo, title: appendBrandPerLocale(errorTitleBody(errorPagesById, page.status), siteMeta.name) }
		: data.seo);

	// Persistent chrome receives reactive locale props; keyed page subtrees read locale context at initialization.
	const locale = $derived(data.locale ?? DEFAULT_LOCALE);
	provideLocale(() => data.locale ?? DEFAULT_LOCALE);

	// Register navigation hooks during layout initialization; the persistent layout owns locale handoff.
	attachLocaleHandoff(() => data.seo.localeHandoffId);
	let pendingTransitions = 0;
	onNavigate((navigation) => {
		const transition = viewTransition(navigation);
		if (!transition) return;
		pendingTransitions += 1;
		void navigation.complete.then(
			() => { pendingTransitions -= 1; },
			() => { pendingTransitions -= 1; },
		);
		return transition;
	});
	// A Back or Forward during that transition reloads the target entry (#557).
	onMount(() => guardHistoryDuringTransitions(window, () => pendingTransitions > 0));

	// Register ScrollTrigger + apply site-wide config early so
	// ScrollTrigger.isTouch and pin behavior are available for all
	// consumers. Plugin-specific loading (DrawSVG, MorphSVG) happens
	// lazily per-consumer at mount.
	if (browser) initScrollTriggerConfig();

	// Kit attaches its link router once hydration resolves, after every onMount.
	// A task later client navigation is live; tests wait for this before acting.
	onMount(() => {
		const marked = setTimeout(() => { document.documentElement.dataset.hydrated = ''; });
		return () => clearTimeout(marked);
	});

	onMount(() => {
		if (!browser) return;
		const stopTheme = syncHydratedTheme();
		startAnalytics();

		// Reading surfaces (cards, article bodies, metrics, graphics) carry data-ripple-exempt.
		const stopRipple = initGlobalRipple({ exclude: '[data-ripple-exempt]' });
		return () => {
			stopTheme();
			stopRipple?.();
		};
	});

	// Registered after the mount above, so the tracker exists when the first navigation reports.
	afterNavigate((navigation) => {
		for (const event of navigationEvents(navigation, page.status)) trackAnalyticsEvent(event);
	});

	const basePath = $derived(delocalizePath(page.url.pathname));
	const navChrome = $derived(localeCopy[locale].navChrome.shared);
	const navigation = createNavigationLifecycle({ beforeNavigate, onNavigate, afterNavigate });
	const MENU_ICONS: Record<string, Component<{ class?: string }>> = {
		'/services': Wrench,
		'/projects': FolderOpen,
		'/blog': Newspaper,
		'/about': UserRound,
		'/contact': Mail,
		[CLIENT_LOGIN_URL]: LogIn,
	};
	const CATALOG_ICONS = Object.fromEntries(
		(Object.keys(CATALOG_ICON_SHAPES) as CatalogIconKey[]).map((icon) => [
			icon,
			((target: unknown, props: { class?: string }) =>
				(MenuCatalogIcon as unknown as (t: unknown, p: { icon: CatalogIconKey; class?: string }) => unknown)(
					target,
					{ ...props, icon },
				)) as Component<{ class?: string }>,
		]),
	) as Record<string, Component<{ class?: string }>>;
	const isCurrent = (href: string) => (href === '/' ? basePath === '/' : basePath.startsWith(href));
	// Up to five non-redundant columns (SERVICES · CLIENT PROJECTS · MY PROJECTS · EXPLORE · CONTACT).
	// Catalog columns collapse by default on mobile; services and own projects use stroke-matched inline
	// SVG icons while client projects use open-net favicons (falling back to FolderOpen offline).
	const menuGroups = $derived(
		groupMenuItems(visibleMenuItems(menuItems, locale), locale, {
			services: visibleMenuItems(footerServices, locale),
			clientProjects: visibleMenuItems(menuClientProjects, locale),
			ownProjects: visibleMenuItems(menuOwnProjects, locale),
		}).map((group) => ({
			label: group.label,
			mobileCollapse: group.mobileCollapse,
			items: group.items.map((item) => ({
				href: menuHref(item.href, locale),
				label: resolveLocale(item.label, locale),
				subtitle: item.subtitle ? resolveLocale(item.subtitle, locale) : undefined,
				current: isMenuItemCurrent(item.href, basePath),
				iconSrc: item.iconSrc,
				icon:
					(item.iconKey ? CATALOG_ICONS[item.iconKey] : undefined) ??
					MENU_ICONS[item.href] ??
					(group.key === 'clientProjects' || group.key === 'myProjects'
						? FolderOpen
						: group.key === 'services'
							? Wrench
							: undefined),
			})),
		})),
	);
	const nextLocale = $derived(
		AVAILABLE_LOCALES[(Math.max(0, AVAILABLE_LOCALES.indexOf(locale)) + 1) % AVAILABLE_LOCALES.length],
	);

	const footer = siteNavigationLabels.footerChrome.footer;
	const footerNav = $derived(
		(footerLinks.length > 0 ? footerLinks : staticMenuItems).map((item) => ({
			label: resolveLocale(item.label, locale),
			href: localizeHref(item.href, locale),
			legal: item.href.startsWith('/legal/'),
		})),
	);
	const servicesColumnLabel = $derived.by(() => {
		const navItem = footerLinks.find((item) => item.href === '/services') ?? menuItems.find((item) => item.href === '/services');
		return navItem
			? resolveLocale(navItem.label, locale)
			: resolveLocale({ en: 'Services', fr: 'Services', es: 'Servicios' }, locale);
	});
	const footerServiceLinks = $derived(
		footerServices.map((service) => ({
			label: resolveLocale(service.label, locale),
			href: localizeHref(service.href, locale),
		})),
	);
	const socialLinks = (['GitHub', 'LinkedIn', 'Upwork'] as const).flatMap((label) => {
		const href = siteMeta.links[label.toLowerCase() as 'github' | 'linkedin' | 'upwork'];
		return href ? [{ href, label, ariaLabel: label, external: true, me: true }] : [];
	});
	const elsewhereLinks = $derived.by(() => {
		const loginItem = menuItems.find((item) => item.href === CLIENT_LOGIN_URL);
		if (!loginItem) return socialLinks;
		const label = resolveLocale(loginItem.label, locale);
		return [
			...socialLinks,
			{ href: menuHref(loginItem.href, locale), label, ariaLabel: label, external: true, me: false },
		];
	});
	const footerGroups = $derived([
		{
			label: resolveLocale(footer.exploreLabel, locale),
			navLabel: resolveLocale(siteNavigationLabels.navChrome.shared.footerNavAria, locale),
			links: footerNav.filter((link) => !link.legal),
		},
		...(footerServiceLinks.length > 0
			? [{ label: servicesColumnLabel, testId: 'footer-services', links: footerServiceLinks }]
			: []),
		{
			label: resolveLocale(footer.legalLabel, locale),
			testId: 'footer-legal',
			links: footerNav.filter((link) => link.legal),
		},
		{ label: resolveLocale(footer.connectLabel, locale), links: elsewhereLinks },
	]);

	let isFullBleed = $derived(basePath === '/' || basePath.startsWith('/projects/') && basePath !== '/projects' || basePath.startsWith('/blog/') && basePath !== '/blog' && basePath !== '/blog/personal');

	function trackProfileLink(event: MouseEvent): void {
		const network = profileClickNetwork(event);
		if (network) trackLinkActivation(event, 'profile_click', { network });
	}
</script>

<svelte:window
	onclick={trackProfileLink}
	onauxclick={trackProfileLink}
/>

{#snippet footerBrand()}
	<Wordmark href={localizeHref('/', locale)} data-testid="footer-wordmark" class="items-baseline text-2xl" />
	<address class="mt-2 font-mono text-xs not-italic text-[var(--muted-foreground)]">{resolveLocale(footer.location, locale)}</address>
{/snippet}

<svelte:head>
	{#if pageRobots(seo)}
		<meta name="robots" content={pageRobots(seo)} />
	{/if}
</svelte:head>

<SiteRoot family="marketing" lang={locale}>
	<SeoHead {...seoHeadProps(seo, locale, data.themeColor)} />
	<div class="site-grid circuit-grid" data-testid="site-grid" aria-hidden="true"></div>

	<div
		style:overflow-anchor={basePath === '/' ? 'none' : undefined}
		class="site-shell flex min-h-screen flex-col overflow-x-clip font-body text-[var(--foreground)]"
	>
		<SiteHeader
			{navigation}
			home={localizeHref('/', locale)}
			links={headerLinks.map((link) => ({
				href: localizeHref(link.href, locale),
				label: resolveLocale(link.label, locale),
				current: isCurrent(link.href),
				priority: link.href === '/contact' ? 1 : Math.max(2, link.priority ?? 1) as 2 | 3,
			}))}
			menuGroups={menuGroups}
			labels={{
				openMenu: navChrome.openMenuAria,
				closeMenu: navChrome.closeMenuAria,
				menu: navChrome.menuOverlayAria,
				menuFooter: '',
				skipToContent: navChrome.skipToContentLabel,
				theme: navChrome.themeToggleAria,
			}}
			language={{
				locale,
				locales: AVAILABLE_LOCALES,
				names: navChrome.languageNames,
				href: (next) => languageHref(new URL(page.url.href), next as Locale, data.seo.localeAlternates),
				label: navChrome.localeSwitcherAria,
				preserveState: !data.seo.localeAlternates || Boolean(data.seo.localeAlternates[nextLocale]),
			}}
		/>

		{#key page.url.pathname}
			<main
				id="main"
				class="flex-1 {isFullBleed ? '' : 'pt-nav-clear'}"
			>{@render children()}</main>
		{/key}

		<!-- Footer wrapper: z-footer paints over the fixed rail (z-rail) -->
		<div class="relative z-footer">

			<SiteFooter edge="hazard"
				brand={footerBrand}
				tagline={resolveLocale(footer.tagline, locale).replace(/^\/\/\s*/, '')}
				groups={footerGroups}
			/>
		</div>
	</div>
</SiteRoot>

<style>
	/* The page grid stays put while content scrolls over it; section grids scroll with their
	   sections. Sized to the large viewport so phones don't jump when the URL bar moves. */
	.site-grid {
		position: fixed;
		inset: 0 0 auto;
		height: 100lvh;
		z-index: -1;
		pointer-events: none;
		contain: strict;
		will-change: transform;
	}
	.site-shell {
		--strip-h: 68px; /* Calibration switch: use 70px for the T=70 candidate. */
	}
	:global(.pt-nav-clear) {
		padding-top: var(--nav-clearance, 5.5rem);
	}

</style>
