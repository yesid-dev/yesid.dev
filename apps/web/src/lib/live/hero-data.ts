type HeroMetricKey = 'vehicles' | 'delay' | 'routes';

export interface HeroMetric {
	value: number;
	key: HeroMetricKey;
	/** Runtime {total} route count substituted into the localized routes sub-label. */
	total?: number;
}

export interface HeroData {
	metrics: HeroMetric[];
}

const ROUTES_TOTAL = 227;

function randomInt(min: number, max: number): number {
	return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min: number, max: number, decimals: number): number {
	return parseFloat((Math.random() * (max - min) + min).toFixed(decimals));
}

export function generateHeroData(): HeroData {
	const vehicles = randomInt(900, 1500);
	const avgDelay = randomFloat(20, 90, 1);
	const routesLive = randomInt(160, ROUTES_TOTAL);

	return {
		metrics: [
			{ value: vehicles, key: 'vehicles' },
			{ value: avgDelay, key: 'delay' },
			{ value: routesLive, key: 'routes', total: ROUTES_TOTAL },
		],
	};
}

// Stable initial data so the first render is deterministic for SSR/tests.
export const INITIAL_HERO_DATA: HeroData = {
	metrics: [
		{ value: 1247, key: 'vehicles' },
		{ value: 47.3, key: 'delay' },
		{ value: 186, key: 'routes', total: 227 },
	],
};
