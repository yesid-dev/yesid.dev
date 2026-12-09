/**
 * Home fallbacks until the CMS schema owns these specific project-level fields.
 */
export const homeLabels = {
	transit: {
		/** Fallback projects.card_line for Transit. */
		line: {
			en: 'My public dashboard · Canadian transit networks',
			fr: 'Mon tableau de bord public · Réseaux canadiens',
			es: 'Mi panel público · Redes de transporte en Canadá',
		},
		/** Runtime network counts shown beside Live when all-feeds aggregate data arrives. */
		networksAll: {
			en: '{n} networks',
			fr: '{n} réseaux',
			es: '{n} redes',
		},
		networksPartial: {
			en: '{live} of {total} networks',
			fr: '{live} sur {total} réseaux',
			es: '{live} de {total} redes',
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
