// LIVE requires vehicles on the road now. A figure Transit does not have is left out, never invented.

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

/** A figure Transit may leave out: null when it did, undefined when the value is malformed. */
function optionalNum(value: unknown): number | null | undefined {
	return value === null || value === undefined ? null : (num(value) ?? undefined);
}

/**
 * Map a raw /api/v1/kpis payload onto the hero's HeroData shape.
 * Returns null unless vehicles are running on at least one route now. The average delay is
 * left out when Transit has none, and routesLive then stands alone without a routesTotal.
 */
export function mapLiveKpis(payload: unknown): LiveHeroSnapshot | null {
	if (typeof payload !== 'object' || payload === null) return null;
	const p = payload as Record<string, unknown>;
	const vehicles = num(p.vehicles);
	const routesLive = num(p.routesLive);
	const freshnessS = num(p.freshnessS);
	const avgDelayS = optionalNum(p.avgDelayS);
	const routesTotal = optionalNum(p.routesTotal);
	const citiesLive = nonNegativeInt(p.citiesLive);
	const citiesTotal = nonNegativeInt(p.citiesTotal);
	const running = vehicles !== null && vehicles > 0 && routesLive !== null && routesLive > 0;
	if (!running || freshnessS === null || citiesLive === 0) return null;
	if (avgDelayS === undefined || routesTotal === undefined) return null;

	const hasCityCounts = citiesLive !== null && citiesTotal !== null && citiesLive <= citiesTotal;

	return {
		freshnessS,
		...(hasCityCounts ? { citiesLive, citiesTotal } : {}),
		data: {
			metrics: [
				{ value: vehicles, key: 'vehicles' },
				...(avgDelayS === null ? [] : [{ value: avgDelayS, key: 'delay' as const }]),
				{ value: routesLive, key: 'routes', ...(routesTotal === null ? {} : { total: routesTotal }) },
			],
		},
	};
}

/**
 * Fetch and map one live snapshot. Any failure (network, timeout, 503,
 * malformed body, no vehicles) resolves to null so the caller falls back to DEMO.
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
