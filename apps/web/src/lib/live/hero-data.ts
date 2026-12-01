export type HeroMetricKey = 'vehicles' | 'delay' | 'routes';

export interface HeroMetric {
	value: number;
	unit?: string;
	key: HeroMetricKey;
	/** Runtime {coverage} percentage substituted into the localized delay sub-label. */
	coverage?: number;
	/** Runtime {total} route count substituted into the localized routes sub-label. */
	total?: number;
}

export interface HeroQueryRow {
	route: string;
	avgDelayS: number;
	vehicles: number;
}

export interface HeroData {
	metrics: HeroMetric[];
	queryRows: HeroQueryRow[];
	queryTime: number;
}

// Real STM bus route numbers for realistic demo data.
export const STM_ROUTES = [
	'24', '80', '121', '51', '165', '18', '45', '69',
	'105', '139', '30', '55', '150', '67', '97',
] as const;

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
	const coverage = randomFloat(80, 95, 1);
	const routesLive = randomInt(160, ROUTES_TOTAL);

	const shuffled = [...STM_ROUTES].sort(() => Math.random() - 0.5).slice(0, 5);
	const queryRows: HeroQueryRow[] = shuffled
		.map((route) => ({
			route,
			avgDelayS: randomFloat(10, 80, 1),
			vehicles: randomInt(8, 35),
		}))
		.sort((a, b) => b.vehicles - a.vehicles);

	return {
		metrics: [
			{ value: vehicles, key: 'vehicles' },
			{ value: avgDelay, unit: 's', key: 'delay', coverage },
			{ value: routesLive, key: 'routes', total: ROUTES_TOTAL },
		],
		queryRows,
		queryTime: randomFloat(0.015, 0.045, 3),
	};
}

// Stable initial data so the first render is deterministic for SSR/tests.
export const INITIAL_HERO_DATA: HeroData = {
	metrics: [
		{ value: 1247, key: 'vehicles' },
		{ value: 47.3, unit: 's', key: 'delay', coverage: 87.6 },
		{ value: 186, key: 'routes', total: 227 },
	],
	queryRows: [
		{ route: '24', avgDelayS: 32.1, vehicles: 28 },
		{ route: '80', avgDelayS: 51.7, vehicles: 24 },
		{ route: '121', avgDelayS: 18.4, vehicles: 22 },
		{ route: '51', avgDelayS: 44.9, vehicles: 19 },
		{ route: '165', avgDelayS: 27.6, vehicles: 17 },
	],
	queryTime: 0.023,
};
