// @repo/shared schema barrel.
// Cross-block primitives first, then per-page and content schemas.

export * from './shared';
export {
	BlockEditorBlockSchema,
	BlockEditorDocSchema,
	LocalizedBlockEditorDocSchema,
} from './blocks';

export * from './about-page';
export * from './contact-page';
export * from './legal-pages';
export * from './home-blocks';
export * from './listing-pages';

export * from './site-pages';
export * from './route-seo';
export * from './site-labels';

export * from './project';
export * from './site-meta';
export * from './blog';
export * from './service';
export * from './morph-shape';
export * from './nav';

export * from './seo';
export { SchemaOrgNodeSchema } from './jsonld';
