import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { assertPinnedCmsOrigin, createClient, defaultDirectusUrl } from './sdk';

describe('scripts/lib/sdk.ts', () => {
	let originalUrl: string | undefined;

	beforeEach(() => {
		originalUrl = process.env.PUBLIC_DIRECTUS_URL;
	});

	afterEach(() => {
		if (originalUrl === undefined) delete process.env.PUBLIC_DIRECTUS_URL;
		else process.env.PUBLIC_DIRECTUS_URL = originalUrl;
	});

	describe('defaultDirectusUrl', () => {
		it('falls back to the production CMS when PUBLIC_DIRECTUS_URL is unset', () => {
			delete process.env.PUBLIC_DIRECTUS_URL;
			expect(defaultDirectusUrl()).toBe('https://cms.yesid.dev');
		});

		it('returns PUBLIC_DIRECTUS_URL when set', () => {
			process.env.PUBLIC_DIRECTUS_URL = 'http://localhost:8055';
			expect(defaultDirectusUrl()).toBe('http://localhost:8055');
		});
	});

	describe('assertPinnedCmsOrigin', () => {
		it('accepts the pinned production origin', () => {
			expect(assertPinnedCmsOrigin('https://cms.yesid.dev')).toBe('https://cms.yesid.dev');
			expect(assertPinnedCmsOrigin('https://cms.yesid.dev/')).toBe('https://cms.yesid.dev');
		});

		it('refuses non-pinned hosts, paths, queries, credentials, and unparseable values', () => {
			for (const bad of [
				'http://cms.yesid.dev',
				'https://cms.yesid.dev/api',
				'https://cms.yesid.dev/?x=1',
				'https://user@cms.yesid.dev',
				'http://localhost:8055',
				'not a url',
			]) {
				expect(() => assertPinnedCmsOrigin(bad)).toThrow();
			}
		});
	});

	describe('createClient', () => {
		it('returns a configured client with request method', () => {
			const client = createClient('http://localhost:8055', 'test-token');
			expect(typeof client.request).toBe('function');
		});
	});
});
