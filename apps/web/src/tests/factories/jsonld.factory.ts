import type { z } from 'zod';
import type { PersonSchema } from '@repo/shared/schemas/jsonld';
import { createFactory } from './_factory';

type Person = z.infer<typeof PersonSchema>;

export const jsonldFactory = createFactory<Person>((seq) => ({
	'@type': 'Person' as const,
	'@id': `https://example.test/person-${seq}#person`,
	name: `Person Name ${seq}`,
	jobTitle: 'Software Engineer',
	image: `https://example.test/avatar-${seq}.png`,
	url: `https://example.test/person-${seq}`,
	sameAs: [`https://github.com/example-${seq}`, `https://linkedin.com/in/example-${seq}`],
	knowsAbout: ['TypeScript', 'SvelteKit', 'SQL'],
	knowsLanguage: ['en', 'fr', 'es'],
	address: {
		'@type': 'PostalAddress' as const,
		addressLocality: 'Montreal',
		addressRegion: 'QC',
		addressCountry: 'CA',
	},
}));
