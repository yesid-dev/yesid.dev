import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { loadWebConfig } from './load-web-config';

import boot from '@yesid/ui/boot.json' with { type: 'json' };
import { SECURITY_HEADERS } from '@yesid/seo-kit/headers';
import { createCspDirectives } from '../../scripts/csp-policy.mjs';

vi.stubEnv('VERCEL_ENV', undefined);
const config = await loadWebConfig().finally(() => vi.unstubAllEnvs());

const themeScriptHash = boot.hash as `sha256-${string}`;
const localeScriptHash = `sha256-${createHash('sha256')
	.update(readFileSync(new URL('../lib/state/locale-boot.js', import.meta.url))).digest('base64')}` as const;
const weatherScriptHash = `sha256-${createHash('sha256')
	.update(readFileSync(new URL('../lib/state/weather-daypart-boot.js', import.meta.url))).digest('base64')}` as const;
const productionDirectives = {
	'default-src': ['self'],
	'script-src': ['self', themeScriptHash, localeScriptHash, weatherScriptHash, 'https://static.cloudflareinsights.com'],
	'style-src': ['self', 'unsafe-inline'],
	'img-src': ['self', 'data:', 'blob:', 'https://i.ytimg.com', 'https://www.google.com', 'https://*.gstatic.com'],
	'font-src': ['self', 'data:'],
	'connect-src': ['self', 'https://api.web3forms.com', 'https://transit.yesid.dev'],
	'manifest-src': ['self'],
	'frame-src': ['https://www.youtube-nocookie.com'],
	'frame-ancestors': ['none'],
	'object-src': ['none'],
	'base-uri': ['self'],
	'form-action': ['self'],
};

const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));

describe('CSP deployment policy', () => {
	it.each([undefined, 'production', 'development', 'ci', 'Preview'])(
		'uses exactly the production directives for VERCEL_ENV=%s',
		(vercelEnv) => {
			expect(createCspDirectives({ themeScriptHash, localeScriptHash, weatherScriptHash, vercelEnv })).toEqual(productionDirectives);
		},
	);

	it('appends only the preview toolbar sources to the same YouTube policy', () => {
		expect(createCspDirectives({ themeScriptHash, localeScriptHash, weatherScriptHash, vercelEnv: 'preview' })).toEqual({
			...productionDirectives,
			'script-src': ['self', themeScriptHash, localeScriptHash, weatherScriptHash, 'https://static.cloudflareinsights.com', 'https://vercel.live'],
			'style-src': ['self', 'unsafe-inline', 'https://vercel.live'],
			'img-src': ['self', 'data:', 'blob:', 'https://i.ytimg.com', 'https://www.google.com', 'https://*.gstatic.com', 'https://vercel.live', 'https://vercel.com'],
			'font-src': ['self', 'data:', 'https://vercel.live', 'https://assets.vercel.com'],
			'connect-src': [
				'self',
				'https://api.web3forms.com',
				'https://transit.yesid.dev',
				'https://vercel.live',
				'wss://ws-us3.pusher.com',
			],
			'frame-src': ['https://www.youtube-nocookie.com', 'https://vercel.live'],
		});
	});
});

describe('production security policy', () => {
	it('keeps static headers aligned with the installed shared policy, except owner-controlled HSTS', () => {
		// HSTS remains Vercel-owned. Adding includeSubDomains at the apex affects
		// every subdomain, and preload is hard to undo: both need the owner's decision.
		const sharedHeaders = Object.entries(SECURITY_HEADERS).filter(([key]) => key.toLowerCase() !== 'strict-transport-security');
		const globalRule = vercel.headers.find(
			(rule: { source: string; has?: unknown; missing?: unknown }) => rule.source === '/(.*)' && !rule.has && !rule.missing,
		);
		expect(globalRule, 'an unconditional shared policy must cover documents and assets').toBeDefined();
		for (const [key, value] of sharedHeaders) {
			const matching = (rule: typeof globalRule) =>
				rule.headers.filter((header: { key: string; value: string }) => header.key.toLowerCase() === key.toLowerCase());
			expect(matching(globalRule).map((header: { value: string }) => header.value), key).toEqual([value]);
			for (const rule of vercel.headers) {
				for (const header of matching(rule)) expect(header.value, `${rule.source}: ${key}`).toBe(value);
			}
		}
		expect(vercel.headers.flatMap((rule: typeof globalRule) => rule.headers).some(
			(header: { key: string }) => header.key.toLowerCase() === 'strict-transport-security',
		), 'HSTS must stay absent from vercel.json pending the owner').toBe(false);
	});

	it('every path answers with DENY framing, nosniff and no framing ancestors', () => {
		const rule = vercel.headers.find((rule: { source: string; has?: unknown }) => rule.source === '/(.*)' && !rule.has);
		expect(rule).toBeDefined();
		const headers = Object.fromEntries(rule.headers.map(({ key, value }: { key: string; value: string }) => [key.toLowerCase(), value]));
		expect(headers['x-frame-options']).toBe('DENY');
		expect(headers['x-content-type-options']).toBe('nosniff');
		expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
	});

	it('resolves the production policy with VERCEL_ENV unset and the boot script hash', () => {
		// The resolved config includes inactive defaults (undefined/false).
		// Compare every active directive, including any unexpected additions.
		const activeDirectives = (directives: NonNullable<typeof config.csp>['directives']) =>
			Object.fromEntries(Object.entries(directives ?? {}).filter(([, value]) => value !== undefined && value !== false));
		expect({ mode: config.csp?.mode, directives: activeDirectives(config.csp?.directives) }).toEqual({
			mode: 'hash',
			directives: productionDirectives,
		});
		expect(activeDirectives(config.csp?.reportOnly)).toEqual({});
	});
});
