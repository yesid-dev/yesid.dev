/**
 * site_labels fetcher (go2-t1c): reads the site_labels singleton and
 * regroups the prefix-named flat columns (a11y_/ui_/pages_/email_) into the
 * nested SiteLabels shape consumed by apps/web components.
 */
import { hrefOr, toLocalizedFields } from '../locale';
import {
	SiteLabelsSchema,
	type BlogEntryRail,
	type LocalizedString,
	type SiteLabels,
} from '@repo/shared/schemas';
import { fetchBlockSingleton } from './singleton';
import type { FetcherContext } from './types';

type Translations = ReadonlyArray<Record<string, unknown> & { languages_code: string }>;

const RAIL_HREF_FIELDS = [
	'blog_chrome_detail_rail_services_href',
	'blog_chrome_detail_rail_contact_href',
	'blog_chrome_detail_rail_route_about_href',
	'blog_chrome_detail_rail_route_case_studies_href',
	'blog_chrome_detail_rail_route_services_href',
	'blog_chrome_detail_rail_route_contact_href',
] as const;

type SiteLabelsRow = { id: string; translations?: Translations } & {
	[K in (typeof RAIL_HREF_FIELDS)[number]]?: string | null;
};

function toBlogEntryRail(raw: SiteLabelsRow, tr: Translations): BlogEntryRail {
	const link = (label: { label: LocalizedString }, value: string | null | undefined, fallback: string) => ({
		...label,
		href: hrefOr(value, fallback),
	});
	return {
		workWithMe: {
			...toLocalizedFields(tr, [
				['title', 'blog_chrome_detail_rail_work_title'],
				['prompt', 'blog_chrome_detail_rail_work_prompt'],
			]),
			primary: link(
				toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_services_label']]),
				raw.blog_chrome_detail_rail_services_href,
				'/services',
			),
			secondary: link(
				toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_contact_label']]),
				raw.blog_chrome_detail_rail_contact_href,
				'/contact',
			),
		},
		routes: {
			...toLocalizedFields(tr, [['title', 'blog_chrome_detail_rail_routes_title']]),
			links: [
				link(
					toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_route_about_label']]),
					raw.blog_chrome_detail_rail_route_about_href,
					'/about',
				),
				link(
					toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_route_case_studies_label']]),
					raw.blog_chrome_detail_rail_route_case_studies_href,
					'/projects',
				),
				link(
					toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_route_services_label']]),
					raw.blog_chrome_detail_rail_route_services_href,
					'/services',
				),
				link(
					toLocalizedFields(tr, [['label', 'blog_chrome_detail_rail_route_contact_label']]),
					raw.blog_chrome_detail_rail_route_contact_href,
					'/contact',
				),
			],
		},
	};
}

export function toSiteLabels(raw: SiteLabelsRow): SiteLabels {
	const tr = raw.translations ?? [];
	const dashboardLabels = toLocalizedFields(tr, [
		['vehiclesLabel', 'hero_dashboard_vehicles_label'], ['vehiclesSub', 'hero_dashboard_vehicles_sub'],
		['vehiclesSubLive', 'hero_dashboard_vehicles_sub_live'], ['delayLabel', 'hero_dashboard_delay_label'],
		['delaySub', 'hero_dashboard_delay_sub'], ['routesLabel', 'hero_dashboard_routes_label'],
		['routesSub', 'hero_dashboard_routes_sub'],
	]);
	return {
		a11y: toLocalizedFields(tr, [
			['animationPause', 'a11y_animation_pause'],
			['animationPlay', 'a11y_animation_play'],
			['photoCredit', 'a11y_photo_credit'],
			['navCapabilities', 'a11y_nav_capabilities'],
			['carouselPrev', 'a11y_carousel_prev'],
			['carouselNext', 'a11y_carousel_next'],
			['replayIntro', 'a11y_replay_intro'],
			['projectImageOpen', 'a11y_project_image_open'],
			['projectImageClose', 'a11y_project_image_close'],
			['architectureDiagram', 'a11y_architecture_diagram'],
			['technologyStackTemplate', 'a11y_technology_stack_template'],
			['trainRocket', 'a11y_train_rocket'],
			['trainLaunch', 'a11y_train_launch'],
			['opensNewTab', 'a11y_opens_new_tab'],
			['projectLinkCaseStudy', 'a11y_project_link_case_study'],
			['projectLinkWebsite', 'a11y_project_link_website'],
			['projectLinkRepo', 'a11y_project_link_repo'],
			['carouselPosition', 'a11y_carousel_position'],
			['carouselPositionOne', 'a11y_carousel_position_one'],
			['quoteDot', 'a11y_quote_dot'],
			['phoneView', 'a11y_phone_view'],
		]),
		ui: {
			topics: toLocalizedFields(tr, [
				['ai', 'ui_topic_ai'],
				['ai-assisted-development', 'ui_topic_ai_assisted_development'],
				['cms', 'ui_topic_cms'],
				['directus', 'ui_topic_directus'],
				['e-commerce', 'ui_topic_e_commerce'],
				['learning', 'ui_topic_learning'],
				['personal-story', 'ui_topic_personal_story'],
				['software-architecture', 'ui_topic_software_architecture'],
				['sveltekit', 'ui_topic_sveltekit'],
				['systems-thinking', 'ui_topic_systems_thinking'],
				['transit-data', 'ui_topic_transit_data'],
				['web-development', 'ui_topic_web_development'],
			]),
			...toLocalizedFields(tr, [
				['markerService', 'ui_marker_service'],
				['backToProjects', 'ui_back_to_projects'], ['errorStatusNote', 'ui_error_status_note'],
				['errorSignLabel', 'ui_error_sign_label'], ['errorSuggestionsLabel', 'ui_error_suggestions_label'],
				['blogEditionTemplate', 'ui_blog_edition_template'],
				['categoryPersonal', 'ui_category_personal'],
				['categoryProfessional', 'ui_category_professional'],
				['watermarkPersonal', 'ui_watermark_personal'],
				['watermarkProfessional', 'ui_watermark_professional'], ['metroCaption', 'ui_metro_caption'],
				['terminalTitle', 'ui_terminal_title'],
				['diagramFailure', 'label_diagram_failure'],
				['tableRegionFallback', 'ui_table_region_fallback'],
			]),
			resultCount: toLocalizedFields(tr, [
				['singular', 'ui_result_count_singular'], ['plural', 'ui_result_count_plural'],
			]),
			languageNames: toLocalizedFields(tr, [
				['en', 'ui_language_name_en'], ['fr', 'ui_language_name_fr'], ['es', 'ui_language_name_es'],
			]),
		},
		pages: toLocalizedFields(tr, [
			['blogEdgeTitle', 'pages_blog_edge_title'], ['projectsEdgeTitle', 'pages_projects_edge_title'],
			['homeSectionProjects', 'pages_home_section_projects'],
			['homeSectionServices', 'pages_home_section_services'],
			['homeSectionAbout', 'pages_home_section_about'],
			['homeSectionTerminus', 'pages_home_section_terminus'],
		]),
		email: toLocalizedFields(tr, [['contactSubjectTemplate', 'email_contact_subject_template']]),
		mediaChrome: toLocalizedFields(tr, [
			['dark', 'media_chrome_dark'],
			['light', 'media_chrome_light'],
			['images', 'media_chrome_images'],
			['previous', 'media_chrome_previous'],
			['next', 'media_chrome_next'],
			['position', 'media_chrome_position'],
			['enlargeDiagram', 'media_chrome_enlarge_diagram'],
			['playVideo', 'media_chrome_play_video'],
			['closeVideo', 'media_chrome_close_video'],
			['youtubeTitle', 'media_chrome_youtube_title'],
			['videos', 'media_chrome_videos'],
			['imagesAndVideos', 'media_chrome_images_and_videos'],
		]),
		annotation: toLocalizedFields(tr, [['clickMe', 'annotation_click_me']]),
		transit: toLocalizedFields(tr, [
			['routesOf', 'hero_transit_routes_of'],
			['stateLive', 'hero_transit_state_live'],
			['updatedJustNow', 'hero_transit_updated_just_now'],
			['updatedAgo', 'hero_transit_updated_ago'],
			['stateHeld', 'hero_transit_state_held'],
			['refresh', 'hero_transit_refresh'],
			['refreshName', 'hero_transit_refresh_name'],
			['refreshing', 'hero_transit_refreshing'],
			['refreshingName', 'hero_transit_refreshing_name'],
			['refreshed', 'hero_transit_refreshed'],
			['refreshFailedKept', 'hero_transit_refresh_failed_kept'],
			['refreshFailedDemo', 'hero_transit_refresh_failed_demo'],
			['seconds', 'hero_transit_age_seconds_plural'],
			['second', 'hero_transit_age_second_singular'],
			['minutes', 'hero_transit_age_minutes_plural'],
			['minute', 'hero_transit_age_minute_singular'],
			['shotAlt', 'hero_transit_shot_alt'],
		]),
		projectsCard: toLocalizedFields(tr, [
			['caseStudy', 'projects_card_case_study'],
			['website', 'projects_card_website'],
			['repo', 'projects_card_repo'],
		]),
		// --- slice-30 t1: code-owned chrome groups ----------------------------
		// Recompose the flat projects_/blog_/services_/nav_/footer_/hero_ columns
		// back into the companion-module shapes so a future regen sources them
		// straight from Directus into the constants the components already import.
		projectsChrome: {
			listing: {
				...toLocalizedFields(tr, [
					['heading', 'projects_chrome_listing_heading'],
					['searchPlaceholder', 'projects_chrome_listing_search_placeholder'],
					['seeAllLink', 'projects_chrome_listing_see_all_link'],
				]),
				filters: toLocalizedFields(tr, [
					['filtersLabel', 'projects_chrome_listing_filters_label'], ['services', 'projects_chrome_listing_filters_services'],
					['techStack', 'projects_chrome_listing_filters_tech_stack'],
					['allLabel', 'projects_chrome_listing_filters_all_label'],
				]),
			},
			detail: {
				...toLocalizedFields(tr, [
					['backToListingLabel', 'projects_chrome_detail_back_to_listing_label'],
					['readmeSectionTitle', 'projects_chrome_detail_readme_section_title'],
				]),
				glance: toLocalizedFields(tr, [
					['overview', 'projects_chrome_detail_glance_overview'], ['impact', 'projects_chrome_detail_glance_impact'],
					['stack', 'projects_chrome_detail_glance_stack'], ['services', 'projects_chrome_detail_glance_services'],
					['links', 'projects_chrome_detail_glance_links'],
					['liveSiteLabel', 'projects_chrome_detail_glance_live_site_label'],
					['githubLabel', 'projects_chrome_detail_glance_github_label'],
					['docsLabel', 'projects_chrome_detail_glance_docs_label'],
					['repoPrivateLabel', 'projects_chrome_detail_glance_repo_private_label'],
				]),
			},
		},
		blogChrome: {
			listing: {
				...toLocalizedFields(tr, [
					['mobileHeading', 'blog_chrome_listing_mobile_heading'],
					['searchPlaceholder', 'blog_chrome_listing_search_placeholder'],
					['toPersonalLabel', 'blog_chrome_listing_to_personal_label'],
					['toPersonalSubtitle', 'blog_chrome_listing_to_personal_subtitle'],
					['toProfessionalLabel', 'blog_chrome_listing_to_professional_label'],
					['toProfessionalSubtitle', 'blog_chrome_listing_to_professional_subtitle'],
				]),
				filters: toLocalizedFields(tr, [
					['filtersLabel', 'blog_chrome_listing_filters_label'],
					['language', 'blog_chrome_listing_filters_language'], ['dateRange', 'blog_chrome_listing_filters_date_range'],
					['from', 'blog_chrome_listing_filters_from'], ['to', 'blog_chrome_listing_filters_to'],
					['tags', 'blog_chrome_listing_filters_tags'],
					['allLabel', 'blog_chrome_listing_filters_all_label'],
				]),
			},
			detail: {
				code: toLocalizedFields(tr, [
					['title', 'blog_chrome_detail_code_title'], ['copyAria', 'blog_chrome_detail_code_copy_aria'],
					['copyLabel', 'blog_chrome_detail_code_copy_label'],
					['errorLabel', 'blog_chrome_detail_code_error_label'],
					['copiedLabel', 'blog_chrome_detail_code_copied_label'],
				]),
				backNav: toLocalizedFields(tr, [
					['toPersonal', 'blog_chrome_detail_back_nav_to_personal'],
					['toDispatches', 'blog_chrome_detail_back_nav_to_dispatches'],
				]),
				entryRail: toBlogEntryRail(raw, tr),
				header: toLocalizedFields(tr, [
					['readingTimeLabel', 'blog_chrome_detail_header_reading_time_label'],
				]),
				page: toLocalizedFields(tr, [
					['metaWords', 'blog_chrome_detail_page_meta_words'],
					['metaReadTime', 'blog_chrome_detail_page_meta_read_time'],
					['metaLanguage', 'blog_chrome_detail_page_meta_language'],
					['metaTags', 'blog_chrome_detail_page_meta_tags'],
				]),
			},
		},
		servicesChrome: {
			listing: {
				...toLocalizedFields(tr, [
					['heading', 'services_chrome_listing_heading'],
					['stationLabelTemplate', 'services_chrome_listing_station_label_template'],
					['deepDiveLabel', 'services_chrome_listing_deep_dive_label'],
					['stationsAria', 'services_chrome_listing_stations_aria'],
				]),
				stationShortLabels: toLocalizedFields(tr, [
					['database-engineering', 'services_chrome_listing_station_short_database_engineering'],
					['data-pipeline', 'services_chrome_listing_station_short_data_pipeline'],
					['analytics-reporting', 'services_chrome_listing_station_short_analytics_reporting'],
					['web-development', 'services_chrome_listing_station_short_web_development'],
				]),
			},
			detail: toLocalizedFields(tr, [
				['backToServicesLabel', 'services_chrome_detail_back_to_services_label'],
				['valuePropositionHeading', 'services_chrome_detail_value_proposition_heading'],
				['deliverablesHeading', 'services_chrome_detail_deliverables_heading'],
				['relatedProjectsHeading', 'services_chrome_detail_related_projects_heading'],
				['relatedProjectsNavAria', 'services_chrome_detail_related_projects_nav_aria'],
				['serviceNavAria', 'services_chrome_detail_service_nav_aria'],
				['stackHeading', 'services_chrome_detail_stack_heading'],
				['otherServicesAria', 'services_chrome_detail_other_services_aria'],
			]),
		},
		navChrome: {
			...toLocalizedFields(tr, [['menuGroupWork', 'nav_chrome_menu_group_work']]),
			directions: toLocalizedFields(tr, [
				['previous', 'nav_chrome_directions_previous'], ['next', 'nav_chrome_directions_next'],
			]),
			shared: toLocalizedFields(tr, [
				['footerNavAria', 'nav_chrome_shared_footer_nav_aria'],
				['clearFiltersLabel', 'nav_chrome_shared_clear_filters_label'],
				['tocHeading', 'nav_chrome_shared_toc_heading'], ['tocMobileButton', 'nav_chrome_shared_toc_mobile_button'],
				['tocCloseAria', 'nav_chrome_shared_toc_close_aria'],
				['tocCounterPrefix', 'nav_chrome_shared_toc_counter_prefix'],
			]),
		},
		footerChrome: {
			footer: toLocalizedFields(tr, [
				['tagline', 'footer_chrome_footer_tagline'], ['location', 'footer_chrome_footer_location'],
				['exploreLabel', 'footer_chrome_footer_explore_label'],
				['legalLabel', 'footer_chrome_footer_legal_label'],
				['connectLabel', 'footer_chrome_footer_connect_label'],
			]),
		},
		heroDashboard: dashboardLabels,
	};
}

export async function fetchSiteLabels({ client }: FetcherContext): Promise<SiteLabels> {
	const row = await fetchBlockSingleton<SiteLabelsRow>(
		client,
		'site_labels',
		'fetchSiteLabels/site_labels',
		['id', ...RAIL_HREF_FIELDS, { translations: ['*'] }],
	);
	return SiteLabelsSchema.parse(toSiteLabels(row));
}
