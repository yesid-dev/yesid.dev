import type { Project } from '#lib/types.ts';
import { createFactory } from './_factory';
import { localizedBlockEditorDoc } from './_block-editor-doc';

const localizedString = (prefix: string, seq: number) => ({
	en: `${prefix} ${seq} (en)`,
	fr: `${prefix} ${seq} (fr)`,
	es: `${prefix} ${seq} (es)`,
});

export const projectFactory = createFactory<Project>((seq) => ({
	slug: `project-${seq}`,
	title: localizedString('Project title', seq),
	oneLiner: localizedString('Project summary', seq),
	description: localizedBlockEditorDoc(seq),
	stack: ['TypeScript', 'SvelteKit'],
	status: 'public',
	kind: 'own',
	featured: false,
	relatedServices: [],
	sections: [
		{
			title: localizedString('Section heading', seq),
			content: localizedBlockEditorDoc(seq),
		},
	],
}));
