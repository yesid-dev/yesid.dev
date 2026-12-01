import { describe, it, expect } from 'vitest';
import { BlogPostSchema, ProjectSchema, ServiceSchema } from '@repo/shared';
import { PersonSchema } from '@repo/shared/schemas/jsonld';
import { blogPostFactory, jsonldFactory, projectFactory, serviceFactory } from './index';

describe('test factories', () => {
	it('serviceFactory produces schema-valid records and honors overrides', () => {
		expect(() => ServiceSchema.parse(serviceFactory.build())).not.toThrow();
		const svc = serviceFactory.build({ station: 7 });
		expect(svc.station).toBe(7);
		expect(() => ServiceSchema.parse(svc)).not.toThrow();
		expect(serviceFactory.batch(3).every((item) => ServiceSchema.safeParse(item).success)).toBe(true);
	});

	it('projectFactory produces schema-valid records and honors overrides', () => {
		expect(() => ProjectSchema.parse(projectFactory.build())).not.toThrow();
		const proj = projectFactory.build({ status: 'private', featured: true });
		expect(proj.status).toBe('private');
		expect(proj.featured).toBe(true);
		expect(() => ProjectSchema.parse(proj)).not.toThrow();
		expect(projectFactory.batch(3).every((item) => ProjectSchema.safeParse(item).success)).toBe(true);
	});

	it('blogPostFactory produces schema-valid records and honors overrides', () => {
		expect(() => BlogPostSchema.parse(blogPostFactory.build())).not.toThrow();
		const post = blogPostFactory.build({ category: 'personal' });
		expect(post.category).toBe('personal');
		expect(() => BlogPostSchema.parse(post)).not.toThrow();
		expect(blogPostFactory.batch(3).every((item) => BlogPostSchema.safeParse(item).success)).toBe(true);
	});

	it('jsonldFactory produces schema-valid Person nodes and honors overrides', () => {
		expect(() => PersonSchema.parse(jsonldFactory.build())).not.toThrow();
		const person = jsonldFactory.build({ name: 'Yesid' });
		expect(person.name).toBe('Yesid');
		expect(() => PersonSchema.parse(person)).not.toThrow();
		expect(jsonldFactory.batch(3).every((item) => PersonSchema.safeParse(item).success)).toBe(true);
	});
});
