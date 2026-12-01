import type { RequestHandler } from './$types';
import { llmsTxt } from '#lib/server/llms.ts';

// Prerendered at build time via vite.config.ts entries.
export const prerender = true;

export const GET: RequestHandler = () =>
	new Response(llmsTxt(), {
		headers: { 'content-type': 'text/plain; charset=utf-8' },
	});
