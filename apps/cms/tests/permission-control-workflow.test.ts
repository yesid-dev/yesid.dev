import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface WorkflowStep {
	name?: string;
	uses?: string;
	run?: string;
	if?: string;
	'working-directory'?: string;
	'continue-on-error'?: boolean;
	env?: Record<string, string>;
}

interface WorkflowJob {
	if?: string;
	needs?: string | string[];
	'timeout-minutes'?: number;
	environment?: { name: string; url?: string } | string;
	env?: Record<string, string>;
	steps: WorkflowStep[];
}

interface CmsWorkflow {
	env?: Record<string, string>;
	on: {
		workflow_dispatch?: {
			inputs?: {
				action?: {
					description?: string;
					options?: string[];
				};
			};
		};
	};
	jobs: Record<string, WorkflowJob>;
}

const workflow = readFileSync(
	join(import.meta.dir, '..', '..', '..', '.github', 'workflows', 'cms.yml'),
	'utf8',
);
const parsed = Bun.YAML.parse(workflow) as CmsWorkflow;
const secretReference = /\$\{\{\s*secrets\s*(?:\.|\[)/;

function normalizeCondition(value: string | undefined): string {
	return (value ?? '').replace(/\s+/g, ' ').trim();
}

test('keeps production configuration out of the workflow top level', () => {
	expect(parsed.env).toBeUndefined();
});

test('runs the live production diff only from trusted main with a step-scoped token', () => {
	const liveDiff = parsed.jobs['live-diff']!;
	expect(liveDiff).toBeDefined();

	expect(normalizeCondition(liveDiff.if)).toBe(
		"!cancelled() && needs.test.result == 'success' && github.ref == 'refs/heads/main' && ( github.event_name == 'push' || ( github.event_name == 'workflow_dispatch' && github.event.inputs.action == 'diff' ) )",
	);
	expect(normalizeCondition(liveDiff.if)).not.toContain('pull_request');
	expect(JSON.stringify(liveDiff.env ?? {})).not.toMatch(secretReference);

	const diffStep = liveDiff.steps.find((step) => step.run === 'bun run sync:diff');
	expect(diffStep).toBeDefined();
	expect(diffStep!['working-directory']).toBe('apps/cms');
	expect(diffStep!.env).toEqual({
		DIRECTUS_ADMIN_TOKEN: '${{ secrets.DIRECTUS_PROD_ADMIN_TOKEN }}',
	});
	const tokenRefs = JSON.stringify(liveDiff).match(/DIRECTUS_PROD_ADMIN_TOKEN/g);
	expect(tokenRefs).toHaveLength(1);
});

test('keeps every production-mutating dispatch job on main and in production environment', () => {
	for (const action of ['push', 'flows-push'] as const) {
		const job = parsed.jobs[action]!;
		expect(job, action).toBeDefined();
		expect(normalizeCondition(job.if), action).toBe(
			`github.event_name == 'workflow_dispatch' && github.event.inputs.action == '${action}' && github.ref == 'refs/heads/main'`,
		);
		const envName = typeof job.environment === 'string' ? job.environment : job.environment?.name;
		expect(envName, action).toBe('production');
	}
});

test('offers separate, unambiguous diff, push and permission audit dispatch actions', () => {
	const actionInput = parsed.on.workflow_dispatch?.inputs?.action;
	expect(actionInput?.options).toEqual(['diff', 'push', 'flows-push', 'permission-control-audit']);
	expect(actionInput?.description).toContain('flows-only push');
	expect(actionInput?.description).toContain('read-only permission audit');
});

test('permission-control-audit is production-gated, authenticated, and GET-only', () => {
	const audit = parsed.jobs['permission-control-audit']!;
	expect(audit).toBeDefined();
	expect(normalizeCondition(audit.if)).toContain(
		"github.event.inputs.action == 'permission-control-audit'",
	);
	expect(normalizeCondition(audit.if)).toContain("github.ref == 'refs/heads/main'");
	expect(audit.needs).toBe('test');
	const envName = typeof audit.environment === 'string' ? audit.environment : audit.environment?.name;
	expect(envName).toBe('production');
	expect(JSON.stringify(audit.env ?? {})).not.toContain('DIRECTUS_ADMIN_TOKEN');

	expect(audit.env).toEqual({
		PUBLIC_DIRECTUS_URL: 'https://cms.yesid.dev',
	});

	const auditStep = audit.steps.find(
		(step) => step.run === 'bun scripts/audit-permission-control-drift.ts --target=prod --dry-run',
	);
	expect(auditStep).toBeDefined();
	expect(auditStep!.env).toEqual({
		DIRECTUS_ADMIN_TOKEN: '${{ secrets.DIRECTUS_PROD_ADMIN_TOKEN }}',
	});
	expect(JSON.stringify(audit).match(/DIRECTUS_PROD_ADMIN_TOKEN/g)).toHaveLength(1);

	const serialized = JSON.stringify(audit);
	for (const forbidden of ['--apply', 'sync:push', 'DIRECTUS_SYNC_INCLUDE_PERMISSIONS']) {
		expect(serialized).not.toContain(forbidden);
	}
});

test('flows-push keeps the production gate and pushes only the flows collection', () => {
	const job = parsed.jobs['flows-push']!;
	expect(job.needs).toBe('test');
	expect(job['timeout-minutes']).toBe(30);
	expect(job.environment).toEqual({ name: 'production', url: 'https://cms.yesid.dev' });
	expect(job.env).toEqual({
		DIRECTUS_ADMIN_TOKEN: '${{ secrets.DIRECTUS_PROD_ADMIN_TOKEN }}',
		DIRECTUS_URL: 'https://cms.yesid.dev',
	});
	expect(job.steps.slice(0, 2).map((step) => step.uses)).toEqual([
		'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
		'./.github/actions/setup',
	]);
	const operations = job.steps.slice(2);
	expect(operations.map((step) => step.run)).toEqual([
		'bun scripts/audit-permission-control-drift.ts --target=prod --dry-run',
		'bun run sync:diff',
		'bun run sync:push -- --no-snapshot --only-collections flows',
		'bun run sync:diff',
	]);
	expect(operations[0]!['continue-on-error']).toBe(true);
	expect(operations[2]!.env).toEqual({
		DIRECTUS_SYNC_ALLOW_PROD_SCHEMA_PUSH: '1',
		DIRECTUS_SYNC_PUSH_ACK: 'sync-push-can-delete-cms-data',
	});
	for (const step of operations) {
		expect(step['working-directory']).toBe('apps/cms');
		expect(step.if).toBeUndefined();
	}
	for (const step of operations.slice(1)) expect(step['continue-on-error']).toBeUndefined();
});
