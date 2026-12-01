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
	.update(readFileSync(new URL('../lib/state/locale-boot.js', import.meta.url)))
	.digest('base64')}` as const;
const weatherScriptHash = `sha256-${createHash('sha256')
	.update(readFileSync(new URL('../lib/state/weather-daypart-boot.js', import.meta.url)))
	.digest('base64')}` as const;

const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));

function serializeDirectives(directives: object): string {
	return JSON.stringify(directives);
}

describe('CSP deployment policy', () => {
	it.each([undefined, 'production', 'development', 'ci', 'Preview'])(
		'enforces strict production invariants without preview sources for VERCEL_ENV=%s',
		(vercelEnv) => {
			const directives = createCspDirectives({
				themeScriptHash,
				localeScriptHash,
				weatherScriptHash,
				vercelEnv,
			})!;
			const scriptSrc = directives['script-src'] ?? [];
			expect(scriptSrc).toContain('self');
			expect(scriptSrc).toContain(themeScriptHash);
			expect(scriptSrc).toContain(localeScriptHash);
			expect(scriptSrc).toContain(weatherScriptHash);
			expect(scriptSrc).not.toContain('unsafe-eval');
			expect(scriptSrc).not.toContain('unsafe-inline');
			expect(directives['frame-ancestors']).toEqual(['none']);
			expect(directives['object-src']).toEqual(['none']);
			expect(directives['base-uri']).toEqual(['self']);
			expect(directives['form-action']).toEqual(['self']);
			expect(directives['connect-src']).toEqual([
				'self',
				'https://api.web3forms.com',
				'https://transit.yesid.dev',
			]);
			expect(serializeDirectives(directives)).not.toContain('vercel.live');
		},
	);

	it('allows preview toolbar sources only when VERCEL_ENV=preview', () => {
		const preview = createCspDirectives({
			themeScriptHash,
			localeScriptHash,
			weatherScriptHash,
			vercelEnv: 'preview',
		})!;
		expect(preview['script-src']).toContain('https://vercel.live');
		expect(preview['script-src']).not.toContain('unsafe-eval');
		expect(preview['frame-src']).toContain('https://www.youtube-nocookie.com');
		expect(preview['frame-src']).toContain('https://vercel.live');
		expect(preview['frame-ancestors']).toEqual(['none']);
		expect(preview['object-src']).toEqual(['none']);
	});
});

describe('production security policy', () => {
	it('keeps static headers aligned with the installed shared policy, except owner-controlled HSTS', () => {
		const sharedHeaders = Object.entries(SECURITY_HEADERS).filter(
			([key]) => key.toLowerCase() !== 'strict-transport-security',
		);
		const globalRule = vercel.headers.find(
			(rule: { source: string; has?: unknown; missing?: unknown }) =>
				rule.source === '/(.*)' && !rule.has && !rule.missing,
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
		expect(
			vercel.headers
				.flatMap((rule: typeof globalRule) => rule.headers)
				.some((header: { key: string }) => header.key.toLowerCase() === 'strict-transport-security'),
			'HSTS must stay absent from vercel.json pending the owner',
		).toBe(false);
	});

	it('every path answers with DENY framing, nosniff and no framing ancestors', () => {
		const rule = vercel.headers.find((rule: { source: string; has?: unknown }) => rule.source === '/(.*)' && !rule.has);
		expect(rule).toBeDefined();
		const headers = Object.fromEntries(
			rule.headers.map(({ key, value }: { key: string; value: string }) => [key.toLowerCase(), value]),
		);
		expect(headers['x-frame-options']).toBe('DENY');
		expect(headers['x-content-type-options']).toBe('nosniff');
		expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
	});

	it('resolves hash-mode production CSP with all boot script hashes and empty reportOnly', () => {
		const activeDirectives = (directives: NonNullable<typeof config.csp>['directives']) =>
			Object.fromEntries(Object.entries(directives ?? {}).filter(([, value]) => value !== undefined && value !== false));
		const active = activeDirectives(config.csp?.directives);
		expect(config.csp?.mode).toBe('hash');
		expect(active['script-src']).toContain(themeScriptHash);
		expect(active['script-src']).toContain(localeScriptHash);
		expect(active['script-src']).toContain(weatherScriptHash);
		expect(active['frame-ancestors']).toEqual(['none']);
		expect(serializeDirectives(active)).not.toContain('vercel.live');
		expect(activeDirectives(config.csp?.reportOnly)).toEqual({});
	});
});
