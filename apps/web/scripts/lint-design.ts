import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
	brandHexViolations,
	collectTextFiles,
	styleRegressionViolations,
	type ForbiddenPattern,
} from '@yesid/gates';

const YESID_FORBIDDEN: readonly ForbiddenPattern[] = [
	{ pattern: /\bbg-bg-/, reason: 'bg-bg-* is not a token utility (use bg-background / bg-card)' },
	{ pattern: /\bborder-bg-/, reason: 'border-bg-* is not a token utility (use border-border-subtle)' },
	{ pattern: /\btext-text-/, reason: 'text-text-* is not a token utility (use text-secondary-foreground)' },
	{ pattern: /var\(--text-light\)/, reason: '--text-light is undefined (use var(--secondary-foreground))' },
	{ pattern: /var\(--dim-foreground\)|var\(--light-foreground\)/, reason: 'aliases to undefined vars (archived in app.css)' },
];

const failures: string[] = [];
const root = fileURLToPath(new URL('../src', import.meta.url));
const snapshot = collectTextFiles(root, { extensions: ['.svelte', '.ts', '.css'] });

const brand = brandHexViolations({
	root,
	snapshot,
	hexes: ['#E07800', '#FFB627'],
	// Existing illustrations and Mermaid's fallback palette. New UI uses tokens.
	allowlist: new Set([
		join(root, 'lib/components/about/train-rocket-shapes.ts'),
		join(root, 'lib/motion/svg/MetroNetwork.svelte'),
		join(root, 'lib/utils/mermaid-theme.ts'),
	]),
});
if (brand.fileCount === 0) failures.push('Brand colour check scanned no source files');
failures.push(...brand.violations);

for (const { reason, hits } of styleRegressionViolations({
	root,
	snapshot,
	forbidden: YESID_FORBIDDEN,
	consolidation: true,
})) {
	if (hits.length > 0) failures.push(`${reason}: ${hits.join(', ')}`);
}

if (failures.length > 0) {
	console.error(failures.join('\n'));
	process.exit(1);
}
