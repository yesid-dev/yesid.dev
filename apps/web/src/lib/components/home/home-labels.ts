/**
 * Home fallbacks until the CMS schema owns these specific project-level fields.
 */
export const homeLabels = {
	transit: {
		/** Fallback projects.card_line for Transit. */
		line: {
			en: 'My public dashboard · Montréal and Ottawa',
			fr: 'Mon tableau de bord public · Montréal et Ottawa',
			es: 'Mi panel público · Montreal y Ottawa',
		},
	},
} as const;

/**
 * The three key facts each home project card shows, by the English label of its case study's
 * "At a glance" row (the rows keep one order in every language).
 */
export const HOME_CARD_KEY_FACTS: Readonly<Record<string, readonly string[]>> = {
	'cafe-arona': ['Business', 'Who runs it', 'I built'],
	vitreva: ['Business', 'Who edits it', 'Yearly cost'],
	'yesid-dev': ['Languages', 'From publish to live', 'What the editor costs'],
};
