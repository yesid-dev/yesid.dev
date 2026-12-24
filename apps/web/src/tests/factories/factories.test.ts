import { describe, it, expect } from 'vitest';
import { BlogPostSchema, ProjectSchema, ServiceSchema } from '@repo/shared';
import { PersonSchema } from '@repo/shared/schemas/jsonld';
import { blogPostFactory, jsonldFactory, projectFactory, serviceFactory } from './index';

describe('test factories', () => {
	it('default factory outputs satisfy their schemas', () => {
		expect(() => ServiceSchema.parse(serviceFactory.build())).not.toThrow();
		expect(() => ProjectSchema.parse(projectFactory.build())).not.toThrow();
		expect(() => BlogPostSchema.parse(blogPostFactory.build())).not.toThrow();
		expect(() => PersonSchema.parse(jsonldFactory.build())).not.toThrow();
	});
});
