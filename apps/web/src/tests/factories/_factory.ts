export interface TestFactory<T> {
	build(overrides?: Partial<T>): T;
	batch(count: number, overrides?: Partial<T>): T[];
}

export function createFactory<T extends Record<string, unknown>>(
	defaults: (seq: number) => T,
): TestFactory<T> {
	let seq = 0;
	const build = (overrides?: Partial<T>): T => ({ ...defaults(++seq), ...overrides });
	return {
		build,
		batch: (count, overrides) => Array.from({ length: count }, () => build(overrides)),
	};
}
