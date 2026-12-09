// LIVE requires every aggregate lane and at least one usable route; DEMO stays labelled.

import type { HeroData, HeroQueryRow } from './hero-data';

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
	/** Seconds since snapshotAt, computed server-side at serve time. */
	freshnessS: number;
	/** Fresh public networks included in the aggregate (Transit Slice 9.1 additive field). */
	citiesLive?: number;
	/** Total declared public networks (Transit Slice 9.1 additive field). */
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

	const queryRows: HeroQueryRow[] = [];
	for (const raw of rawRoutes.slice(0, 5)) {
		if (typeof raw !== 'object' || raw === null) return null;
		const row = raw as Record<string, unknown>;
		if (row.avgDelayS === null) continue;
		const route = typeof row.route === 'string' && row.route.length > 0 ? row.route : null;
		const rowVehicles = num(row.vehicles);
		const rowDelay = num(row.avgDelayS);
		if (route === null || rowVehicles === null || rowDelay === null) return null;
		queryRows.push({ route, avgDelayS: rowDelay, vehicles: rowVehicles });
	}
	if (queryRows.length === 0) return null;

	const hasCityCounts =
		citiesLive !== null &&
		citiesTotal !== null &&
		citiesTotal > 0 &&
		citiesLive > 0 &&
		citiesLive <= citiesTotal;

	return {
		freshnessS,
		...(hasCityCounts ? { citiesLive, citiesTotal } : {}),
		data: {
			metrics: [
				{ value: vehicles, key: 'vehicles' },
				// coverage arrives as a 0-1 fraction; the CMS delaySub template interpolates "{coverage}% COVERAGE".
				{ value: avgDelayS, unit: 's', key: 'delay', coverage: Math.round(coverage * 1000) / 10 },
				{ value: routesLive, key: 'routes', ...(routesTotal !== null ? { total: routesTotal } : {}) },
			],
			queryRows,
			queryTime: 0,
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
		const started = Date.now();
		const timeout = AbortSignal.timeout(LIVE_FETCH_TIMEOUT_MS);
		const combinedSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
		const res = await fetchFn(LIVE_KPIS_URL, { cache: 'no-store', signal: combinedSignal });
		if (!res.ok) return null;
		const snapshot = mapLiveKpis(await res.json());
		if (!snapshot) return null;
		snapshot.data.queryTime = Math.max(0.001, parseFloat(((Date.now() - started) / 1000).toFixed(3)));
		return snapshot;
	} catch {
		return null;
	}
}
