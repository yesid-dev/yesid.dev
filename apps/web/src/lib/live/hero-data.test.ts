import { describe, it, expect } from 'vitest';
import { generateHeroData, INITIAL_HERO_DATA } from './hero-data.js';

describe('generateHeroData', () => {
	it('returns 3 metrics', () => {
		const data = generateHeroData();
		expect(data.metrics).toHaveLength(3);
	});

	it('returns vehicles metric within 900-1500', () => {
		const data = generateHeroData();
		const vehicles = data.metrics.find((m) => m.key === 'vehicles');
		expect(vehicles).toBeDefined();
		expect(vehicles!.value).toBeGreaterThanOrEqual(900);
		expect(vehicles!.value).toBeLessThanOrEqual(1500);
		expect(Number.isInteger(vehicles!.value)).toBe(true);
	});

	it('returns delay metric within 20-90', () => {
		const data = generateHeroData();
		const delay = data.metrics.find((m) => m.key === 'delay');
		expect(delay).toBeDefined();
		expect(delay!.value).toBeGreaterThanOrEqual(20);
		expect(delay!.value).toBeLessThanOrEqual(90);
	});

	it('returns routes metric within 160-227', () => {
		const data = generateHeroData();
		const routes = data.metrics.find((m) => m.key === 'routes');
		expect(routes).toBeDefined();
		expect(routes!.value).toBeGreaterThanOrEqual(160);
		expect(routes!.value).toBeLessThanOrEqual(227);
		expect(routes!.total).toBe(227);
		expect(Number.isInteger(routes!.value)).toBe(true);
	});

	it('generates different data on successive calls', () => {
		const a = generateHeroData();
		const b = generateHeroData();
		const aVals = a.metrics.map((m) => m.value);
		const bVals = b.metrics.map((m) => m.value);
		expect(aVals).not.toEqual(bVals);
	});
});

describe('INITIAL_HERO_DATA', () => {
	it('has the same metric shape as generateHeroData output', () => {
		expect(INITIAL_HERO_DATA.metrics).toHaveLength(3);
		expect(INITIAL_HERO_DATA.metrics.map((m) => m.key)).toEqual(['vehicles', 'delay', 'routes']);
	});
});
