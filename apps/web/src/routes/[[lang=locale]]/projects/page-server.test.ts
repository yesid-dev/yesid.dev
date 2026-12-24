import { describe, expect, it } from 'vitest';
import { createContentCatalog } from '#lib/catalog/index.ts';
import { projectFactory, serviceFactory } from '../../../tests/factories';
import { load } from './+page.server';

const project = (status: 'public' | 'private' | 'wip', stack: string[], relatedServices: string[]) =>
	projectFactory.build({ status, stack, relatedServices });

function filters(projects: ReturnType<typeof project>[], source: Parameters<typeof createContentCatalog>[0] = {}, lang?: string) {
	const services = ['alpha', 'zeta'].map((id) => serviceFactory.build({ id }));
	const hidden = serviceFactory.build({ id: 'hidden', visible: false });
	const { stackItems, serviceIds } = load(
		{ params: { lang } },
		createContentCatalog({ projects, services: [...services, hidden], ...source }),
	);
	return { stackItems, serviceIds };
}

describe('projects listing filters', () => {
	it('offers each stack item and service once, in order, from public and work-in-progress projects', () => {
		expect(filters([
			project('public', ['Zeta', 'Alpha'], ['zeta', 'alpha']),
			project('wip', ['Alpha', 'Beta'], ['alpha']),
		])).toEqual({ stackItems: ['Alpha', 'Beta', 'Zeta'], serviceIds: ['alpha', 'zeta'] });
	});

	it('leaves out private projects and services without a page', () => {
		expect(filters([
			project('public', ['Visible'], ['alpha', 'hidden', 'unknown']),
			project('private', ['Secret'], ['zeta']),
		])).toEqual({ stackItems: ['Visible'], serviceIds: ['alpha'] });
	});

	it('offers nothing in a language that is switched off or when the projects page is unpublished', () => {
		const rows = [project('public', ['SQL'], ['alpha'])];
		expect(filters(rows, { locales: ['en'] }, 'fr')).toEqual({ stackItems: [], serviceIds: [] });
		expect(filters(rows, { locales: ['fr'] }, 'fr')).toEqual({ stackItems: ['SQL'], serviceIds: ['alpha'] });
		expect(filters(rows, { pages: [] })).toEqual({ stackItems: [], serviceIds: [] });
	});
});
