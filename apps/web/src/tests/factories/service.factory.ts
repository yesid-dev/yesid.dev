import type { Service } from '#lib/types.ts';
import { createFactory } from './_factory';

const localizedString = (prefix: string, seq: number) => ({
	en: `${prefix} ${seq} en`,
	fr: `${prefix} ${seq} fr`,
	es: `${prefix} ${seq} es`,
});

export const serviceFactory = createFactory<Service>((seq) => ({
	id: `service-${seq}`,
	title: localizedString('Service title', seq),
	description: localizedString('Service description', seq),
	station: ((seq - 1) % 10) + 1,
	relatedProjects: [],
}));
