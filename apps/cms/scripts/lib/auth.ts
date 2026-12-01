/**
 * Directus admin-token resolution with fallback flow.
 *
 * Supports three auth paths:
 *   1. Vercel build token: DIRECTUS_BUILD_TOKEN on production only. Vercel
 *      previews are never allowed to resolve a build credential.
 *   2. DIRECTUS_ADMIN_TOKEN: fallback for local development and operator scripts.
 *   3. DIRECTUS_ADMIN_EMAIL + DIRECTUS_ADMIN_PASSWORD: last resort via POST /auth/login.
 */

import { assertPinnedCmsOrigin, PINNED_CMS_ORIGIN } from './sdk';

export interface AdminTokenOptions {
	/** Set false for mutating system scripts that must never authenticate as Build Bot. */
	allowBuildToken?: boolean;
}

export async function getAdminToken(
	directusUrl: string,
	options: AdminTokenOptions = {},
): Promise<string> {
	if (options.allowBuildToken !== false) {
		if (process.env.VERCEL_ENV === 'production') {
			assertPinnedCmsOrigin(
				directusUrl,
				`Refusing a non-canonical CMS URL for production. Expected ${PINNED_CMS_ORIGIN}.`,
			);
			if (!process.env.DIRECTUS_BUILD_TOKEN) {
				throw new Error('Production Vercel builds require DIRECTUS_BUILD_TOKEN.');
			}
			return process.env.DIRECTUS_BUILD_TOKEN;
		}

		if (process.env.VERCEL_ENV === 'preview') {
			throw new Error('Build credentials are disabled on Vercel previews.');
		}

		if (process.env.DIRECTUS_BUILD_TOKEN) {
			return process.env.DIRECTUS_BUILD_TOKEN;
		}
	}
	if (process.env.DIRECTUS_ADMIN_TOKEN) {
		return process.env.DIRECTUS_ADMIN_TOKEN;
	}
	const email = process.env.DIRECTUS_ADMIN_EMAIL;
	const password = process.env.DIRECTUS_ADMIN_PASSWORD;
	if (!email || !password) {
		throw new Error(
			'Need DIRECTUS_ADMIN_TOKEN, or DIRECTUS_ADMIN_EMAIL + DIRECTUS_ADMIN_PASSWORD. ' +
				'Supply the selected credential through the environment before running this command.',
		);
	}
	const res = await fetch(`${directusUrl}/auth/login`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ email, password }),
	});
	if (!res.ok) {
		throw new Error(
			`[auth] ${res.status} ${res.statusText}: check admin creds and ${directusUrl} reachability`,
		);
	}
	const body = (await res.json()) as { data: { access_token: string } };
	return body.data.access_token;
}
