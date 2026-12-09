import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import contract from '../../../../../contracts/kpis-v1.examples.json';
import {
	fetchLiveKpis,
	LIVE_KPIS_URL,
	LIVE_POLL_MS,
	mapLiveKpis,
	startLiveKpiPolling,
} from './live-kpis';

// Real-shaped payload from the deployed endpoint (2026-07-02), including a
// negative avgDelayS (early buses are part of the contract).
const validPayload = {
	snapshotAt: '2026-07-03T01:15:40Z',
	freshnessS: 20,
	vehicles: 448,
	avgDelayS: 64,
	coverage: 0.81,
	routesLive: 143,
	routesTotal: 227,
	topRoutes: [
		{ route: '439', vehicles: 10, avgDelayS: -45 },
		{ route: '747', vehicles: 10, avgDelayS: 221 },
		{ route: '141', vehicles: 7, avgDelayS: 18 },
		{ route: '48', vehicles: 7, avgDelayS: 49 },
		{ route: '49', vehicles: 7, avgDelayS: 53 },
	],
};

describe('shared KPI v1 examples', () => {
	it('keeps the exact Transit 8314d2f3 example bytes', () => {
		// Transit parses these bytes directly in kpis-contract.test.mjs, without
		// reserializing JSON. Hash the original UTF-8 file, including its final LF.
		const bytes = readFileSync(new URL('../../../../../contracts/kpis-v1.examples.json', import.meta.url));
		expect(createHash('sha256').update(bytes).digest('hex')).toBe(
			'a040edee590d8c1480e9388db9be0ed39e46df5deaa98f6ee108e2b750ccec89',
		);
	});

	it.each(contract.examples)('$name maps to the agreed hero state and route list', async (example) => {
		const headers = new Headers();
		for (const [name, value] of Object.entries(example.headers)) {
			if (typeof value === 'string') headers.set(name, value);
		}
		const snapshot = await fetchLiveKpis(async () => new Response(JSON.stringify(example.body), {
			status: example.status,
			headers,
		}));
		expect(snapshot ? 'live' : 'demo').toBe(example.hero.mode);
		expect(snapshot?.data.queryRows.map(row => row.route) ?? []).toEqual(example.hero.routes);
	});
});

describe('mapLiveKpis', () => {
	it('maps a full payload onto HeroData (metrics keyed, coverage as %)', () => {
		const snap = mapLiveKpis(validPayload);
		expect(snap).not.toBeNull();
		expect(snap!.freshnessS).toBe(20);
		const [vehicles, delay, routes] = snap!.data.metrics;
		expect(vehicles).toEqual({ value: 448, key: 'vehicles' });
		expect(delay.key).toBe('delay');
		expect(delay.value).toBe(64);
		expect(delay.coverage).toBe(81);
		expect(routes).toEqual({ value: 143, key: 'routes', total: 227 });
		expect(snap!.data.queryRows).toHaveLength(5);
		expect(snap!.data.queryRows[0]).toEqual({ route: '439', avgDelayS: -45, vehicles: 10 });
	});

	it('accepts fewer than 5 topRoutes (overnight) and caps at 5', () => {
		const two = { ...validPayload, topRoutes: validPayload.topRoutes.slice(0, 2) };
		expect(mapLiveKpis(two)!.data.queryRows).toHaveLength(2);
		const seven = { ...validPayload, topRoutes: [...validPayload.topRoutes, ...validPayload.topRoutes.slice(0, 2)] };
		expect(mapLiveKpis(seven)!.data.queryRows).toHaveLength(5);
	});

	it('returns null when any lane is null (honest-null: DEMO, not partial-live)', () => {
		expect(mapLiveKpis({ ...validPayload, avgDelayS: null })).toBeNull();
		expect(mapLiveKpis({ ...validPayload, vehicles: null })).toBeNull();
		expect(mapLiveKpis({ ...validPayload, topRoutes: [] })).toBeNull();
		expect(mapLiveKpis({ ...validPayload, topRoutes: [{ route: '51', vehicles: null, avgDelayS: 3 }] })).toBeNull();
		expect(mapLiveKpis(null)).toBeNull();
		expect(mapLiveKpis('nope')).toBeNull();
	});

	it('maps additive multi-network counts (Transit PR #1752) and rejects all-stale citiesLive=0', () => {
		const full = mapLiveKpis({
			...validPayload,
			vehicles: 4084,
			routesLive: 1159,
			routesTotal: 2293,
			citiesLive: 39,
			citiesTotal: 39,
		});
		expect(full).not.toBeNull();
		expect(full!.citiesLive).toBe(39);
		expect(full!.citiesTotal).toBe(39);
		expect(full!.data.metrics[0]).toEqual({ value: 4084, key: 'vehicles' });
		expect(full!.data.metrics[2]).toEqual({ value: 1159, key: 'routes', total: 2293 });

		const partial = mapLiveKpis({ ...validPayload, citiesLive: 38, citiesTotal: 39 });
		expect(partial!.citiesLive).toBe(38);
		expect(partial!.citiesTotal).toBe(39);

		// Authoritative all-stale aggregate stays DEMO even if numeric fields were somehow present.
		expect(mapLiveKpis({ ...validPayload, citiesLive: 0, citiesTotal: 39 })).toBeNull();

		// Malformed network counts are ignored without dropping valid KPI lanes.
		const badCounts = mapLiveKpis({ ...validPayload, citiesLive: 40, citiesTotal: 39 });
		expect(badCounts).not.toBeNull();
		expect(badCounts!.citiesLive).toBeUndefined();
		expect(badCounts!.citiesTotal).toBeUndefined();
	});

	it('keeps live KPIs when routesTotal is null during schedule reload, and rejects non-numeric routesTotal', () => {
		const noTotal = mapLiveKpis({
			...validPayload,
			vehicles: 2867,
			routesLive: 796,
			routesTotal: null,
			citiesLive: 26,
			citiesTotal: 39,
		});
		expect(noTotal).not.toBeNull();
		expect(noTotal!.data.metrics[2]).toEqual({ value: 796, key: 'routes' });
		expect(mapLiveKpis({ ...validPayload, routesTotal: '227' })).toBeNull();
	});
});

describe('fetchLiveKpis', () => {
	it('resolves a stamped snapshot on 200 with no-store', async () => {
		const fetchFn = (async (url: RequestInfo | URL, init?: RequestInit) => {
			expect(String(url)).toBe(LIVE_KPIS_URL);
			expect(init?.cache).toBe('no-store');
			return new Response(JSON.stringify(validPayload), { status: 200 });
		}) as typeof fetch;
		const snap = await fetchLiveKpis(fetchFn);
		expect(snap).not.toBeNull();
		expect(snap!.data.queryTime).toBeGreaterThan(0);
	});

	it('resolves null on 503 (pipeline cold) and on network error', async () => {
		const cold = (async () => new Response('cold', { status: 503 })) as typeof fetch;
		expect(await fetchLiveKpis(cold)).toBeNull();
		const boom = (async () => {
			throw new Error('offline');
		}) as unknown as typeof fetch;
		expect(await fetchLiveKpis(boom)).toBeNull();
	});
});

describe('startLiveKpiPolling', () => {
	let visibilityDocument: EventTarget & { hidden: boolean };

	beforeEach(() => {
		vi.useFakeTimers();
		visibilityDocument = Object.assign(new EventTarget(), { hidden: false });
		vi.stubGlobal('document', visibilityDocument);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('polls immediately when visible and again at the live cadence', () => {
		const poll = vi.fn();
		const stop = startLiveKpiPolling(poll);

		expect(poll).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(LIVE_POLL_MS - 1);
		expect(poll).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(1);
		expect(poll).toHaveBeenCalledTimes(2);

		stop();
	});

	it('does not poll on a hidden start or hidden interval ticks', () => {
		visibilityDocument.hidden = true;
		const poll = vi.fn();
		const stop = startLiveKpiPolling(poll);

		vi.advanceTimersByTime(LIVE_POLL_MS * 2);
		expect(poll).not.toHaveBeenCalled();

		stop();
	});

	it('polls immediately when a hidden document becomes visible', () => {
		visibilityDocument.hidden = true;
		const poll = vi.fn();
		const stop = startLiveKpiPolling(poll);

		visibilityDocument.hidden = false;
		visibilityDocument.dispatchEvent(new Event('visibilitychange'));
		expect(poll).toHaveBeenCalledTimes(1);

		stop();
	});

	it('restarts the cadence after waking instead of firing the mount-anchored tick', () => {
		visibilityDocument.hidden = true;
		const poll = vi.fn();
		const stop = startLiveKpiPolling(poll);
		vi.advanceTimersByTime(LIVE_POLL_MS - 1);

		visibilityDocument.hidden = false;
		visibilityDocument.dispatchEvent(new Event('visibilitychange'));
		expect(poll).toHaveBeenCalledTimes(1);
		expect(vi.getTimerCount()).toBe(1);

		vi.advanceTimersByTime(1);
		expect(poll).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(LIVE_POLL_MS - 1);
		expect(poll).toHaveBeenCalledTimes(2);

		stop();
	});

	it('suppresses interval ticks and clears timers after the document returns hidden', () => {
		visibilityDocument.hidden = true;
		const poll = vi.fn();
		const stop = startLiveKpiPolling(poll);
		expect(vi.getTimerCount()).toBe(0);
		visibilityDocument.hidden = false;
		visibilityDocument.dispatchEvent(new Event('visibilitychange'));
		expect(vi.getTimerCount()).toBe(1);

		visibilityDocument.hidden = true;
		visibilityDocument.dispatchEvent(new Event('visibilitychange'));
		expect(vi.getTimerCount()).toBe(0);
		vi.advanceTimersByTime(LIVE_POLL_MS * 2);
		expect(poll).toHaveBeenCalledTimes(1);

		stop();
	});

	it('aborts in-flight poll signal on hide and teardown', () => {
		const signals: AbortSignal[] = [];
		const stop = startLiveKpiPolling((signal) => {
			if (signal) signals.push(signal);
		});
		expect(signals).toHaveLength(1);
		expect(signals[0]!.aborted).toBe(false);

		visibilityDocument.hidden = true;
		visibilityDocument.dispatchEvent(new Event('visibilitychange'));
		expect(signals[0]!.aborted).toBe(true);

		visibilityDocument.hidden = false;
		visibilityDocument.dispatchEvent(new Event('visibilitychange'));
		expect(signals).toHaveLength(2);
		expect(signals[1]!.aborted).toBe(false);

		stop();
		expect(signals[1]!.aborted).toBe(true);
	});

	it('clears its interval and visibility listener on teardown', () => {
		const removeEventListener = vi.spyOn(visibilityDocument, 'removeEventListener');
		const poll = vi.fn();
		const stop = startLiveKpiPolling(poll);

		stop();
		expect(vi.getTimerCount()).toBe(0);
		expect(removeEventListener).toHaveBeenCalledWith(
			'visibilitychange',
			expect.any(Function),
		);

		vi.advanceTimersByTime(LIVE_POLL_MS);
		visibilityDocument.dispatchEvent(new Event('visibilitychange'));
		expect(poll).toHaveBeenCalledTimes(1);
	});
});
