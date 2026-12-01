import { createDirectus, rest, staticToken } from '@directus/sdk';
import type { DirectusClient, RestClient, StaticTokenClient } from '@directus/sdk';
import { createQueuedFetch } from './queued-fetch';

export const PINNED_CMS_ORIGIN = 'https://cms.yesid.dev';

/** Directus URL for ops scripts: `PUBLIC_DIRECTUS_URL`, else production. */
export function defaultDirectusUrl(): string {
	return process.env.PUBLIC_DIRECTUS_URL ?? PINNED_CMS_ORIGIN;
}

/** Validate that a URL resolves strictly to the pinned production CMS origin. */
export function assertPinnedCmsOrigin(value: string, message = 'Expected the pinned HTTPS CMS origin'): string {
	let parsed: URL;
	try {
		parsed = new URL(value);
	} catch {
		throw new Error(message);
	}
	if (
		parsed.origin !== PINNED_CMS_ORIGIN ||
		parsed.pathname !== '/' ||
		parsed.search ||
		parsed.hash ||
		parsed.username ||
		parsed.password
	) {
		throw new Error(message);
	}
	return parsed.origin;
}

export function createClient<TSchema extends object = object>(
	url: string,
	token: string,
): DirectusClient<TSchema> & StaticTokenClient<TSchema> & RestClient<TSchema> {
	const queuedFetch = createQueuedFetch();
	return createDirectus<TSchema>(url, { globals: { fetch: queuedFetch } })
		.with(staticToken(token))
		.with(rest());
}
