import type { Config } from '@sveltejs/kit/vite';

type ScriptHash = `sha256-${string}`;
type CspDirectives = NonNullable<NonNullable<Config['csp']>['directives']>;

export function createCspDirectives({ themeScriptHash, localeScriptHash, weatherScriptHash, vercelEnv }: {
	themeScriptHash: ScriptHash;
	localeScriptHash?: ScriptHash;
	weatherScriptHash?: ScriptHash;
	vercelEnv?: string;
}): CspDirectives {
	const preview = vercelEnv === 'preview';
	return {
		'default-src': ['self'],
		// Cloudflare's proxy injects its Web Analytics beacon; it reports to the same-origin /cdn-cgi/rum.
		'script-src': ['self', themeScriptHash, ...(localeScriptHash ? [localeScriptHash] : []), ...(weatherScriptHash ? [weatherScriptHash] : []), 'https://static.cloudflareinsights.com', ...(preview ? (['https://vercel.live'] as const) : [])],
		'style-src': ['self', 'unsafe-inline', ...(preview ? (['https://vercel.live'] as const) : [])],
		'img-src': ['self', 'data:', 'blob:', 'https://i.ytimg.com', 'https://www.google.com', 'https://*.gstatic.com', ...(preview ? (['https://vercel.live', 'https://vercel.com'] as const) : [])],
		'font-src': ['self', 'data:', ...(preview ? (['https://vercel.live', 'https://assets.vercel.com'] as const) : [])],
		'connect-src': [
			'self',
			'https://api.web3forms.com',
			'https://transit.yesid.dev',
			...(preview ? (['https://vercel.live', 'wss://ws-us3.pusher.com'] as const) : []),
		],
		'manifest-src': ['self'],
		'frame-src': ['https://www.youtube-nocookie.com', ...(preview ? (['https://vercel.live'] as const) : [])],
		'frame-ancestors': ['none'],
		'object-src': ['none'],
		'base-uri': ['self'],
		'form-action': ['self'],
	};
}
