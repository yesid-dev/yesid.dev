// Site interface copy. The CMS exporter derives each label's column from its path here, so
// renaming or adding a label needs the matching column in Directus.

import { z } from 'zod';
import { LocalizedStringSchema } from './shared';

const BlogEntryRailLinkSchema = z.object({
	label: LocalizedStringSchema,
	href: z.string().min(1),
});

/** Boxes beside each blog article: a work-with-me prompt and route links. */
const BlogEntryRailSchema = z.object({
	workWithMe: z.object({
		title: LocalizedStringSchema,
		prompt: LocalizedStringSchema,
		primary: BlogEntryRailLinkSchema,
		secondary: BlogEntryRailLinkSchema,
	}),
	routes: z.object({
		title: LocalizedStringSchema,
		links: z.array(BlogEntryRailLinkSchema).min(1),
	}),
});

export type BlogEntryRail = z.infer<typeof BlogEntryRailSchema>;
export type BlogEntryRailLink = z.infer<typeof BlogEntryRailLinkSchema>;

export const SiteLabelsSchema = z.object({
	a11y: z.object({
		animationPause: LocalizedStringSchema,
		animationPlay: LocalizedStringSchema,
		navCapabilities: LocalizedStringSchema,
		carouselPrev: LocalizedStringSchema,
		carouselNext: LocalizedStringSchema,
		/** "Replay intro": hero dot replay button aria-label. */
		replayIntro: LocalizedStringSchema,
		projectImageOpen: LocalizedStringSchema,
		projectImageClose: LocalizedStringSchema,
		architectureDiagram: LocalizedStringSchema,
		photoCredit: LocalizedStringSchema.optional(),
		/** Train/rocket toy accessible names on About. */
		trainRocket: LocalizedStringSchema,
		trainLaunch: LocalizedStringSchema,
		/** Suffix announced after a link that opens a new tab. */
		opensNewTab: LocalizedStringSchema,
		/** Accessible names of a project card's own links. */
		projectLinkCaseStudy: LocalizedStringSchema,
		projectLinkWebsite: LocalizedStringSchema,
		projectLinkRepo: LocalizedStringSchema,
		/** Home carousel position, plural view and single view. */
		carouselPosition: LocalizedStringSchema,
		carouselPositionOne: LocalizedStringSchema,
		/** Accessible name of an About quote dot; placeholders {index} and {total}. */
		quoteDot: LocalizedStringSchema,
		/** Project card phone-screenshot description appended after the title. */
		phoneView: LocalizedStringSchema,
		/** Accessible name of the link beside a section heading. */
		headingLink: LocalizedStringSchema,
	}),
	ui: z.object({
		topics: z.object({
			'ai': LocalizedStringSchema,
			'ai-assisted-development': LocalizedStringSchema,
			'cms': LocalizedStringSchema,
			'directus': LocalizedStringSchema,
			'e-commerce': LocalizedStringSchema,
			'learning': LocalizedStringSchema,
			'personal-story': LocalizedStringSchema,
			'software-architecture': LocalizedStringSchema,
			'sveltekit': LocalizedStringSchema,
			'systems-thinking': LocalizedStringSchema,
			'transit-data': LocalizedStringSchema,
			'web-development': LocalizedStringSchema,
		}),
		/** Back link on a project page. */
		backToProjects: LocalizedStringSchema,
		errorStatusNote: LocalizedStringSchema,
		errorSignLabel: LocalizedStringSchema,
		errorSuggestionsLabel: LocalizedStringSchema,
		categoryPersonal: LocalizedStringSchema,
		categoryProfessional: LocalizedStringSchema,
		watermarkPersonal: LocalizedStringSchema,
		watermarkProfessional: LocalizedStringSchema,
		/** One line naming the hero's metro map: "STM métro + REM". */
		metroCaption: LocalizedStringSchema,
		terminalTitle: LocalizedStringSchema,
		/** Accessible fallback of a diagram that could not render. */
		diagramFailure: LocalizedStringSchema,
		/** Accessible name of a table's scroll region when it has no text cells. */
		tableRegionFallback: LocalizedStringSchema,
		/** Listing result-count, per-locale singular/plural ({count} placeholder). */
		resultCount: z.object({
			singular: LocalizedStringSchema,
			plural: LocalizedStringSchema,
		}),
		/** The button that folds or opens every section of a page. */
		sections: z.object({
			collapse: LocalizedStringSchema,
			expand: LocalizedStringSchema,
			collapseTitle: LocalizedStringSchema,
			expandTitle: LocalizedStringSchema,
		}),
		/** Display names for each published language (localized endonym/exonym). */
		languageNames: z.object({
			en: LocalizedStringSchema,
			fr: LocalizedStringSchema,
			es: LocalizedStringSchema,
		}),
	}),
	pages: z.object({
		/** Small heading above an article's title on its share card. */
		blogEdgeTitle: LocalizedStringSchema,
		projectsEdgeTitle: LocalizedStringSchema,
		homeSectionProjects: LocalizedStringSchema,
		homeSectionServices: LocalizedStringSchema,
		homeSectionAbout: LocalizedStringSchema,
		homeSectionTerminus: LocalizedStringSchema,
	}),
	email: z.object({
		contactSubjectTemplate: LocalizedStringSchema,
	}),
	/** Article and project media chrome, shared by galleries and the lightbox. */
	mediaChrome: z.object({
		dark: LocalizedStringSchema,
		light: LocalizedStringSchema,
		images: LocalizedStringSchema,
		previous: LocalizedStringSchema,
		next: LocalizedStringSchema,
		position: LocalizedStringSchema,
		enlargeDiagram: LocalizedStringSchema,
		playVideo: LocalizedStringSchema,
		closeVideo: LocalizedStringSchema,
		youtubeTitle: LocalizedStringSchema,
		videos: LocalizedStringSchema,
		imagesAndVideos: LocalizedStringSchema,
	}),
	/** Hand-drawn annotation caption. The glyph set stays in code. */
	annotation: z.object({
		clickMe: LocalizedStringSchema,
	}),
	/** Home Transit card words; figures stay runtime-owned. */
	transit: z.object({
		routesOf: LocalizedStringSchema,
		stateLive: LocalizedStringSchema,
		updatedJustNow: LocalizedStringSchema,
		updatedAgo: LocalizedStringSchema,
		stateHeld: LocalizedStringSchema,
		refresh: LocalizedStringSchema,
		refreshName: LocalizedStringSchema,
		refreshing: LocalizedStringSchema,
		refreshingName: LocalizedStringSchema,
		refreshed: LocalizedStringSchema,
		refreshFailedKept: LocalizedStringSchema,
		refreshFailedDemo: LocalizedStringSchema,
		seconds: LocalizedStringSchema,
		second: LocalizedStringSchema,
		minutes: LocalizedStringSchema,
		minute: LocalizedStringSchema,
		shotAlt: LocalizedStringSchema,
		/** How many transit networks the live figures cover; {n}, {live} and {total} placeholders. */
		networksAll: LocalizedStringSchema,
		networksPartial: LocalizedStringSchema,
	}),
	/** Project card action labels, shared by Home and the listing. */
	projectsCard: z.object({
		caseStudy: LocalizedStringSchema,
		website: LocalizedStringSchema,
		repo: LocalizedStringSchema,
		workInProgress: LocalizedStringSchema,
	}),
	/** The invitation on the picture shown when a page is shared. */
	shareCard: z.object({
		home: LocalizedStringSchema,
		contact: LocalizedStringSchema,
		about: LocalizedStringSchema,
		services: LocalizedStringSchema,
		service: LocalizedStringSchema,
		projects: LocalizedStringSchema,
		project: LocalizedStringSchema,
		blog: LocalizedStringSchema,
		projectEyebrow: LocalizedStringSchema,
	}),
	projectsChrome: z.object({
		listing: z.object({
			heading: LocalizedStringSchema,
			searchPlaceholder: LocalizedStringSchema,
			seeAllLink: LocalizedStringSchema,
			filters: z.object({
				filtersLabel: LocalizedStringSchema,
				services: LocalizedStringSchema,
				techStack: LocalizedStringSchema,
				allLabel: LocalizedStringSchema,
			}),
		}),
		detail: z.object({
			backToListingLabel: LocalizedStringSchema,
			readmeSectionTitle: LocalizedStringSchema,
			glance: z.object({
				overview: LocalizedStringSchema,
				impact: LocalizedStringSchema,
				stack: LocalizedStringSchema,
				services: LocalizedStringSchema,
				links: LocalizedStringSchema,
				liveSiteLabel: LocalizedStringSchema,
				githubLabel: LocalizedStringSchema,
				docsLabel: LocalizedStringSchema,
				repoPrivateLabel: LocalizedStringSchema,
			}),
		}),
	}),
	blogChrome: z.object({
		listing: z.object({
			/** Fallback for the /blog heading when Blog page text has none. */
			mobileHeading: LocalizedStringSchema,
			searchPlaceholder: LocalizedStringSchema,
			/** Sidebar link from /blog to /blog/personal, and back. */
			toPersonalLabel: LocalizedStringSchema,
			toPersonalSubtitle: LocalizedStringSchema,
			toProfessionalLabel: LocalizedStringSchema,
			toProfessionalSubtitle: LocalizedStringSchema,
			filters: z.object({
				filtersLabel: LocalizedStringSchema,
				tags: LocalizedStringSchema,
				allLabel: LocalizedStringSchema,
			}),
		}),
		detail: z.object({
			code: z.object({
				title: LocalizedStringSchema,
				copyAria: LocalizedStringSchema,
				copyLabel: LocalizedStringSchema,
				errorLabel: LocalizedStringSchema,
				copiedLabel: LocalizedStringSchema,
			}),
			backNav: z.object({
				toPersonal: LocalizedStringSchema,
				toDispatches: LocalizedStringSchema,
			}),
			entryRail: BlogEntryRailSchema,
			header: z.object({
				readingTimeLabel: LocalizedStringSchema,
			}),
			page: z.object({
				metaWords: LocalizedStringSchema,
				metaReadTime: LocalizedStringSchema,
				metaLanguage: LocalizedStringSchema,
				metaTags: LocalizedStringSchema,
			}),
		}),
	}),
	servicesChrome: z.object({
		listing: z.object({
			heading: LocalizedStringSchema,
			deepDiveLabel: LocalizedStringSchema,
			/** Accessible name of the station strip. */
			stationsAria: LocalizedStringSchema,
			/** Compact station-tab labels keyed by service id, short forms for the
			 *  horizontal tab rail (the full titles are too long). */
			stationShortLabels: z.object({
				'database-engineering': LocalizedStringSchema,
				'data-pipeline': LocalizedStringSchema,
				'analytics-reporting': LocalizedStringSchema,
				'web-development': LocalizedStringSchema,
			}),
		}),
		detail: z.object({
			backToServicesLabel: LocalizedStringSchema,
			valuePropositionHeading: LocalizedStringSchema,
			deliverablesHeading: LocalizedStringSchema,
			relatedProjectsHeading: LocalizedStringSchema,
			relatedProjectsNavAria: LocalizedStringSchema,
			serviceNavAria: LocalizedStringSchema,
			stackHeading: LocalizedStringSchema,
			/** Accessible name of the previous/next links at the end of a service page. */
			otherServicesAria: LocalizedStringSchema,
		}),
		/** The Prices card. Optional until Directus holds these words. */
		prices: z.object({
			heading: LocalizedStringSchema.optional(),
			intro: LocalizedStringSchema.optional(),
			notIncludedLabel: LocalizedStringSchema.optional(),
			extrasHeading: LocalizedStringSchema.optional(),
			/** Contains `{price}`. */
			fromPrice: LocalizedStringSchema.optional(),
			/** Contains `{price}`. */
			monthlyPrice: LocalizedStringSchema.optional(),
			/** The currency, the tax and when the price is confirmed. */
			note: LocalizedStringSchema.optional(),
			/** The link to the contact page that closes the card. */
			contactLink: LocalizedStringSchema.optional(),
		}),
	}),
	navChrome: z.object({
		/** Menu headings and links; Explore and Connect reuse the footer labels. */
		menu: z.object({
			services: LocalizedStringSchema,
			clientProjects: LocalizedStringSchema,
			myProjects: LocalizedStringSchema,
			allServices: LocalizedStringSchema,
			allProjects: LocalizedStringSchema,
		}),
		directions: z.object({
			previous: LocalizedStringSchema,
			next: LocalizedStringSchema,
		}),
		shared: z.object({
			openMenuAria: LocalizedStringSchema,
			closeMenuAria: LocalizedStringSchema,
			menuOverlayAria: LocalizedStringSchema,
			themeToggleAria: LocalizedStringSchema,
			localeSwitcherAria: LocalizedStringSchema,
			skipToContentLabel: LocalizedStringSchema,
			footerNavAria: LocalizedStringSchema,
			clearFiltersLabel: LocalizedStringSchema,
			tocHeading: LocalizedStringSchema,
			tocMobileButton: LocalizedStringSchema,
			tocCloseAria: LocalizedStringSchema,
		}),
	}),
	footerChrome: z.object({
		footer: z.object({
			tagline: LocalizedStringSchema,
			location: LocalizedStringSchema,
			exploreLabel: LocalizedStringSchema,
			legalLabel: LocalizedStringSchema,
			connectLabel: LocalizedStringSchema,
		}),
	}),
	heroDashboard: z.object({
		vehiclesLabel: LocalizedStringSchema,
		delayLabel: LocalizedStringSchema,
		routesLabel: LocalizedStringSchema,
	}),
});
export type SiteLabels = z.infer<typeof SiteLabelsSchema>;
