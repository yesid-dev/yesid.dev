// LIVE requires every aggregate lane and at least one usable route; DEMO stays labelled.

import type { HeroData } from './hero-data';

export const LIVE_KPIS_URL = 'https://transit.yesid.dev/api/v1/kpis';

/* The 45-second poll interval exceeds the endpoint's 30-second cache cadence. */
export const LIVE_POLL_MS = 45_000;
const LIVE_FETCH_TIMEOUT_MS = 8_000;

export function startLiveKpiPolling(poll: (signal?: AbortSignal) => void | Promise<void>): () => void {
	let timer: ReturnType<typeof setInterval> | undefined;
	let controller: AbortController | undefined;

	const clearTimer = () => {
		if (timer !== undefined) {
			clearInterval(timer);
			timer = undefined;
		}
	};

	const abortInFlight = () => {
		controller?.abort();
		controller = undefined;
	};

	const runPoll = () => {
		abortInFlight();
		controller = new AbortController();
		void poll(controller.signal);
	};

	const syncVisibility = () => {
		clearTimer();
		if (document.hidden) {
			abortInFlight();
			return;
		}
		runPoll();
		timer = setInterval(runPoll, LIVE_POLL_MS);
	};

	syncVisibility();
	document.addEventListener('visibilitychange', syncVisibility);
	return () => {
		clearTimer();
		abortInFlight();
		document.removeEventListener('visibilitychange', syncVisibility);
	};
}

export interface LiveHeroSnapshot {
	data: HeroData;
	/** Usable route names validated from topRoutes. */
	routes: string[];
	/** Seconds since snapshotAt, computed server-side at serve time. */
	freshnessS: number;
	/** Fresh public networks included in the aggregate. */
	citiesLive?: number;
	/** Total declared public networks. */
	citiesTotal?: number;
}

function num(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function nonNegativeInt(value: unknown): number | null {
	return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/**
 * Map a raw /api/v1/kpis payload onto the hero's HeroData shape.
 * Returns null unless every required aggregate lane is present and finite, with at
 * least one route that has a delay. Null-delay routes are omitted individually, and
 * a null routesTotal renders routesLive without a denominator rather than dropping to DEMO.
 */
export function mapLiveKpis(payload: unknown): LiveHeroSnapshot | null {
	if (typeof payload !== 'object' || payload === null) return null;
	const p = payload as Record<string, unknown>;
	const vehicles = num(p.vehicles);
	const avgDelayS = num(p.avgDelayS);
	const coverage = num(p.coverage);
	const routesLive = num(p.routesLive);
	const routesTotal = num(p.routesTotal);
	const invalidRoutesTotal = p.routesTotal !== null && p.routesTotal !== undefined && routesTotal === null;
	const freshnessS = num(p.freshnessS);
	const rawRoutes = Array.isArray(p.topRoutes) ? p.topRoutes : null;
	const citiesLive = nonNegativeInt(p.citiesLive);
	const citiesTotal = nonNegativeInt(p.citiesTotal);
	if (
		vehicles === null ||
		avgDelayS === null ||
		coverage === null ||
		routesLive === null ||
		invalidRoutesTotal ||
		freshnessS === null ||
		rawRoutes === null ||
		rawRoutes.length === 0 ||
		citiesLive === 0
	) {
		return null;
	}

	const routes: string[] = [];
	for (const raw of rawRoutes.slice(0, 5)) {
		if (typeof raw !== 'object' || raw === null) return null;
		const row = raw as Record<string, unknown>;
		if (row.avgDelayS === null) continue;
		const route = typeof row.route === 'string' && row.route.length > 0 ? row.route : null;
		const rowVehicles = num(row.vehicles);
		const rowDelay = num(row.avgDelayS);
		if (route === null || rowVehicles === null || rowDelay === null) return null;
		routes.push(route);
	}
	if (routes.length === 0) return null;

	const hasCityCounts =
		citiesLive !== null &&
		citiesTotal !== null &&
		citiesTotal > 0 &&
		citiesLive > 0 &&
		citiesLive <= citiesTotal;

	return {
		routes,
		freshnessS,
		...(hasCityCounts ? { citiesLive, citiesTotal } : {}),
		data: {
			metrics: [
				{ value: vehicles, key: 'vehicles' },
				{ value: avgDelayS, key: 'delay' },
				{ value: routesLive, key: 'routes', ...(routesTotal !== null ? { total: routesTotal } : {}) },
			],
		},
	};
}

/**
 * Fetch and map one live snapshot. Any failure (network, timeout, 503,
 * malformed body, missing lane) resolves to null so the caller falls back to DEMO.
 */
export async function fetchLiveKpis(
	fetchFn: typeof fetch = fetch,
	signal?: AbortSignal,
): Promise<LiveHeroSnapshot | null> {
	try {
		const timeout = AbortSignal.timeout(LIVE_FETCH_TIMEOUT_MS);
		const combinedSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
		const res = await fetchFn(LIVE_KPIS_URL, { cache: 'no-store', signal: combinedSignal });
		if (!res.ok) return null;
		return mapLiveKpis(await res.json());
	} catch {
		return null;
	}
}
