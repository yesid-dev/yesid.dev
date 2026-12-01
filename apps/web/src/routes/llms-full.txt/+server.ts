import type { RequestHandler } from './$types';
import { llmsFullTxt } from '#lib/server/llms.ts';

// Prerendered at build time via vite.config.ts entries.
export const prerender = true;

export const GET: RequestHandler = () =>
	new Response(llmsFullTxt(), {
		headers: { 'content-type': 'text/plain; charset=utf-8' },
	});
