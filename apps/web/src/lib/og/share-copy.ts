// The invitation on share cards and in descriptions. The words come from the CMS.

import { sitePageLabels } from '#lib/content/site-page-labels.ts';
import type { Locale } from '#lib/types.ts';
import { resolveLocale } from '#lib/utils/locale.ts';
import type { OgCard, OgCtaTone } from './card';

/** A page that asks for contact gets the conversion colour. */
const TONES = {
	home: 'conversion',
	contact: 'conversion',
	about: 'action',
	services: 'action',
	service: 'action',
	projects: 'action',
	project: 'action',
	blog: 'action',
} as const satisfies Record<string, OgCtaTone>;

export type ShareKind = keyof typeof TONES;

export const shareInvitation = (kind: ShareKind, locale: Locale): string => resolveLocale(sitePageLabels.shareCard[kind], locale);

export const shareCta = (kind: ShareKind, locale: Locale): Pick<OgCard, 'cta' | 'ctaTone'> => ({
	cta: shareInvitation(kind, locale),
	ctaTone: TONES[kind],
});

const DESCRIPTION_MAX_LENGTH = 200;
const straightApostrophes = (text: string) => text.replaceAll('’', "'");

/**
 * Closes CMS copy with the invitation, so authors only write the hook. Keeps copy that
 * already ends with it, and copy with no room left: sentences are never cut to fit.
 */
export function withShareCta(text: string, label: string): string {
	const trimmed = text.trim();
	const invitation = `${label}.`;
	if (straightApostrophes(trimmed).endsWith(straightApostrophes(invitation))) return trimmed;
	const sentence = /[.!?…]$/u.test(trimmed) ? trimmed : `${trimmed}.`;
	const invited = `${sentence} ${invitation}`;
	return invited.length <= DESCRIPTION_MAX_LENGTH ? invited : trimmed;
}
