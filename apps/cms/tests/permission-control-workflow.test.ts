import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface WorkflowStep {
	run?: string;
}

interface WorkflowJob {
	if?: string;
	environment?: { name: string } | string;
	steps: WorkflowStep[];
}

interface CmsWorkflow {
	on: {
		workflow_dispatch?: {
			inputs?: Record<string, { options?: string[] }>;
		};
	};
	jobs: Record<string, WorkflowJob>;
}

const workflow = readFileSync(
	join(import.meta.dir, '..', '..', '..', '.github', 'workflows', 'cms.yml'),
	'utf8',
);
const parsed = Bun.YAML.parse(workflow) as CmsWorkflow;

const condition = (value: string | undefined) => (value ?? '').replace(/\s+/g, ' ').trim();

test('production jobs require main, manual dispatch, and the production environment', () => {
	const productionJobs = Object.entries(parsed.jobs).filter(([name]) => name !== 'test');
	expect(productionJobs.length).toBeGreaterThan(0);

	for (const [name, job] of productionJobs) {
		const cond = condition(job.if);
		expect(cond, name).toContain("github.ref == 'refs/heads/main'");
		expect(cond, name).toContain("github.event_name == 'workflow_dispatch'");
		expect(cond, name).not.toContain('pull_request');
		expect(cond, name).not.toContain("github.event_name == 'push'");

		const envName = typeof job.environment === 'string' ? job.environment : job.environment?.name;
		expect(envName, name).toBe('production');
	}
});

test('workflow_dispatch offers only supported operations', () => {
	const inputs = parsed.on.workflow_dispatch?.inputs ?? {};
	expect(Object.keys(inputs)).toEqual(['action']);
	expect(inputs.action?.options).toEqual(['diff', 'push', 'flows-push', 'permission-control-audit']);
});

test('permission-control-audit cannot write', () => {
	const audit = parsed.jobs['permission-control-audit'];
	expect(audit).toBeDefined();

	const auditStep = audit!.steps.find((step) =>
		step.run?.includes('audit-permission-control-drift.ts'),
	);
	expect(auditStep?.run).toContain('--dry-run');

	const serialized = JSON.stringify(audit);
	for (const forbidden of ['--apply', 'sync:push']) {
		expect(serialized).not.toContain(forbidden);
	}
});
