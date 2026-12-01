import { z } from 'zod';
import { LocalizedStringSchema } from './shared';

export const HeroAnimContentSchema = z.object({
	scrollDown: LocalizedStringSchema,
});

export const HeroContentSchema = z.object({
	headline: z.object({
		line1: LocalizedStringSchema,
		line2: LocalizedStringSchema,
		/** Completes the animated visual headline for assistive technology. */
		ariaSuffix: LocalizedStringSchema,
	}),
	subheadline: LocalizedStringSchema,
	subtitle: LocalizedStringSchema,
	ctaWork: LocalizedStringSchema,
	ctaContact: LocalizedStringSchema,
	opening: z.object({
		sentence: LocalizedStringSchema,
		lead: LocalizedStringSchema,
		ctaProject: LocalizedStringSchema,
	}),
	ctaWorkHref: z.string(),
	scene: z.object({
		name: LocalizedStringSchema,
		open: LocalizedStringSchema,
		close: LocalizedStringSchema,
	}),
	sqlPanel: z.object({
		held: LocalizedStringSchema,
		failure: LocalizedStringSchema,
		prompt: LocalizedStringSchema,
		/** Badge in the demo state (simulated data). */
		liveLabel: LocalizedStringSchema,
		/** Badge when live transit KPIs are on screen. */
		liveBadge: LocalizedStringSchema,
		columns: z.object({
			route: LocalizedStringSchema,
			avgDelayS: LocalizedStringSchema,
			vehicles: LocalizedStringSchema,
		}),
		metaTemplate: LocalizedStringSchema,
		/** Values for {updatedAgo}; liveTemplate holds the {seconds} placeholder. */
		stamps: z.object({
			demo: LocalizedStringSchema,
			refreshed: LocalizedStringSchema,
			liveTemplate: LocalizedStringSchema,
		}),
	}),
	refreshButton: z.object({
		label: LocalizedStringSchema,
		helper: LocalizedStringSchema,
		/** Helper when live KPIs are on screen. */
		helperLive: LocalizedStringSchema,
	}),
	heroAnim: HeroAnimContentSchema,
});

export const ManifestoContentSchema = z.object({
	statement: z.object({
		line1: LocalizedStringSchema,
		lineHuge: LocalizedStringSchema,
		line3Part1: LocalizedStringSchema,
		line3Highlight: LocalizedStringSchema,
		line3Part2: LocalizedStringSchema,
	}),
	terminal: z.object({
		user: LocalizedStringSchema,
		command: LocalizedStringSchema,
	}),
	pills: z
		.array(
			z.object({
				label: LocalizedStringSchema,
				serviceId: z.string(),
			}),
		)
		.readonly(),
	edgeLeft: z.object({
		sectionNumber: LocalizedStringSchema,
		sectionName: LocalizedStringSchema,
		location: LocalizedStringSchema,
	}),
	edgeRight: z.object({
		lat: LocalizedStringSchema,
		lng: LocalizedStringSchema,
		src: LocalizedStringSchema,
		via: LocalizedStringSchema,
		dst: LocalizedStringSchema,
		node: LocalizedStringSchema,
		status: LocalizedStringSchema,
	}),
	edgeBottom: z.object({
		connected: LocalizedStringSchema,
		line: LocalizedStringSchema,
		url: LocalizedStringSchema,
		version: LocalizedStringSchema,
		scrollHint: LocalizedStringSchema,
	}),
	transit: z.object({
		arrivalLabel: LocalizedStringSchema,
		platformBadge: LocalizedStringSchema,
		directionBadge: LocalizedStringSchema,
	}),
	ticks: z.array(z.string()).readonly(),
	hiddenTransitLines: z
		.array(
			z.object({
				name: LocalizedStringSchema,
				color: z.string(),
			}),
		)
		.readonly(),
});

export const ProofReelContentSchema = z.object({
	viewAllLabel: LocalizedStringSchema,
	viewAllHref: z.string(),
});

export const ServicesGridContentSchema = z.object({
	/** Aria-label template containing the {title} placeholder. */
	viewIllustrationAria: LocalizedStringSchema,
	viewAllLink: LocalizedStringSchema,
});

export const AboutIntroContentSchema = z.object({
	name: LocalizedStringSchema,
	title: LocalizedStringSchema,
	bio: LocalizedStringSchema,
	moreLink: LocalizedStringSchema,
});

export const CtaContentSchema = z.object({
	heading: LocalizedStringSchema,
	subtitle: LocalizedStringSchema,
	ctaContact: LocalizedStringSchema,
	ctaGithub: LocalizedStringSchema,
});

const BoardRowSchema = z.object({
	label: LocalizedStringSchema,
	description: LocalizedStringSchema,
	action: LocalizedStringSchema,
});
const LinkedBoardRowSchema = BoardRowSchema.extend({ href: z.string() });

export const CloserContentSchema = z.object({
	cta: z.object({
		label: LocalizedStringSchema,
		href: z.string(),
	}),
	rows: z.object({
		contact: LinkedBoardRowSchema,
		/** Links to the GitHub profile in site meta. */
		connect: BoardRowSchema,
		read: LinkedBoardRowSchema,
		about: LinkedBoardRowSchema,
	}),
	/** Handwritten ending drawn under the board. */
	closingLabel: LocalizedStringSchema,
	terminal: z.object({
		title: LocalizedStringSchema,
		city: LocalizedStringSchema,
		encoding: LocalizedStringSchema,
		/** Footer label template containing the {count} placeholder. */
		destinationsLabel: LocalizedStringSchema,
		prompt: LocalizedStringSchema,
	}),
});

export type HeroAnimContent = z.infer<typeof HeroAnimContentSchema>;
export type HeroContent = z.infer<typeof HeroContentSchema>;
export type ManifestoContent = z.infer<typeof ManifestoContentSchema>;
export type ProofReelContent = z.infer<typeof ProofReelContentSchema>;
export type ServicesGridContent = z.infer<typeof ServicesGridContentSchema>;
export type AboutIntroContent = z.infer<typeof AboutIntroContentSchema>;
export type CtaContent = z.infer<typeof CtaContentSchema>;
export type CloserContent = z.infer<typeof CloserContentSchema>;
