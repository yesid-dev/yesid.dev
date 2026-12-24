// directus-sync CLI config. See: https://github.com/tractr/directus-sync
//
// CommonJS on purpose: the package is ESM, and directus-sync's loader does not
// unwrap `.default`, so an ESM config resolves with every field undefined.
//
// Usage and credentials: apps/cms/README.md. dumpPath is relative to this file.

/** @type {import('directus-sync').Config} */
module.exports = {
	// Connection. The CLI's native env parsing reads DIRECTUS_URL +
	// DIRECTUS_TOKEN; DIRECTUS_ADMIN_TOKEN is an alias so
	// the scripts and the sync CLI share one token variable.
	directusUrl: process.env.DIRECTUS_URL || 'https://cms.yesid.dev',
	directusToken:
		process.env.DIRECTUS_ADMIN_TOKEN || process.env.DIRECTUS_TOKEN,
	// directus-sync@3 requires email/password in its Zod schema alongside
	// token. Both are accepted: token takes precedence at runtime, email+
	// password are the fallback the CLI actually uses for auth.
	directusEmail: process.env.DIRECTUS_ADMIN_EMAIL,
	directusPassword: process.env.DIRECTUS_ADMIN_PASSWORD,

	// Dump layout
	dumpPath: './directus',
	collectionsPath: 'collections',
	snapshotPath: 'snapshot',
	// Nothing reads the GraphQL/OpenAPI dump.
	specs: false,

	// Webhooks are deprecated in favor of flows.
	flows: { enabled: true, path: 'flows' },
	operations: { enabled: true, path: 'operations' },
	permissions: { enabled: true, path: 'permissions' },
	presets: { enabled: true, path: 'presets' },
	panels: { enabled: true, path: 'panels' },
	dashboards: { enabled: true, path: 'dashboards' },
	policies: { enabled: true, path: 'policies' },
	roles: { enabled: true, path: 'roles' },
	settings: { enabled: true, path: 'settings' },
	translations: { enabled: true, path: 'translations' },
	webhooks: { enabled: false },

	// Less noise on CI; enable locally via DEBUG=1.
	debug: Boolean(process.env.DEBUG),
};
