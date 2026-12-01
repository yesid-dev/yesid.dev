// See https://svelte.dev/docs/kit/types#app.d.ts
import type { PageSeo } from '@repo/shared/schemas';
import type { ErrorPageContent } from '@repo/shared/types';

declare global {
	namespace App {
		/* Status-specific error copy is attached by handleError. */
		interface Error {
			message: string;
			/** Error page content matching the response status code, resolved from generated static content. */
			cmsErrorPage?: ErrorPageContent;
		}
		interface Locals {}
		interface PageData {
			seo: PageSeo;
		}
	}
}

declare module '*.svg?raw' {
	const content: string;
	export default content;
}

export {};
