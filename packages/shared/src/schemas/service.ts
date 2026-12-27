import { z } from 'zod';
import { LocalizedStringSchema } from './shared';
import { ImpactMetricSchema } from './impact-metric';

const ServiceSectionSchema = z.object({
	title: LocalizedStringSchema,
	content: LocalizedStringSchema,
});

/** One option a client can buy, with one price in whole Canadian dollars, before tax. */
const ServicePriceSchema = z.object({
	/** Stable name, unique within a service. */
	key: z.string().min(1),
	amount: z.number().int().min(1).max(100_000),
	/** Bought on top of an option; listed after them, under Extras. */
	extra: z.boolean(),
	/** The amount is where the price starts, not the final price. */
	starting: z.boolean(),
	monthly: z.boolean(),
	label: LocalizedStringSchema,
	/** What the client gets, one short point a line. */
	details: LocalizedStringSchema,
	/** What the price leaves out. */
	notIncluded: LocalizedStringSchema.optional(),
	/** What the client pays another company, such as Shopify. Links are written `[Shopify](https://...)`. */
	paidToOthers: LocalizedStringSchema.optional(),
});

export const ServiceSchema = z.object({
	/** Stable kebab-case identifier used by project service links. */
	id: z.string().min(1),
	title: LocalizedStringSchema,
	description: LocalizedStringSchema,
	/** Sequential journey position starting at 1; no fixed maximum. */
	station: z.number(),
	/** Illustration filename that cascades to projects linked to this service. */
	svg: z.string().optional(),
	/** False hides the service from listings and filters; absence defaults to visible. */
	visible: z.boolean().optional(),
	/** Project slugs must reference existing projects. */
	relatedProjects: z.array(z.string()),

	// Detail page fields, all optional
	subtitle: LocalizedStringSchema.optional(),
	valueProposition: LocalizedStringSchema.optional(),
	seoDescription: LocalizedStringSchema.optional(),
	deliverables: z.array(LocalizedStringSchema).optional(),
	stack: z.array(z.string()).optional(),
	sections: z.array(ServiceSectionSchema).optional(),
	/** Only the options shown on the site, in order. */
	prices: z.array(ServicePriceSchema).optional(),

	// Home page Services Grid fields
	benefitHeadline: LocalizedStringSchema.optional(),
	impactMetric: ImpactMetricSchema.optional(),
});

export type ServiceSection = z.infer<typeof ServiceSectionSchema>;
export type ServicePrice = z.infer<typeof ServicePriceSchema>;
export type Service = z.infer<typeof ServiceSchema>;
