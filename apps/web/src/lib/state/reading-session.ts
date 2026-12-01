// Pure reading-position planning, handoff blob serialization, early-capture parsing,
// cancellable detail-section restoration, and navigation reading session state machine.

export const HANDOFF_BLOB_VERSION = 1;

export interface FocusSnapshot {
	/** Stable, locale-free field id (`data-handoff-focus`), re-derived after remount. */
	key: string;
	start: number | null;
	end: number | null;
}

export interface HandoffBlob {
	v: number;
	/** Restore scope: delocalized path or stable translated-route identity. */
	path: string;
	/** Scroll snapshot owned by the active scroll-context. */
	scroll: unknown;
	focus: FocusSnapshot | null;
	/** Capture time in ms supplied by the caller. */
	ts: number;
}

export function makeBlob(args: {
	path: string;
	scroll: unknown;
	focus: FocusSnapshot | null;
	ts: number;
}): HandoffBlob {
	return { v: HANDOFF_BLOB_VERSION, ...args };
}

export function serializeBlob(blob: HandoffBlob): string {
	return JSON.stringify(blob);
}

/** Parse and gate a stored handoff blob; returns null on version, scope, or JSON mismatch. */
export function parseBlob(raw: string | null, expectedPath: string): HandoffBlob | null {
	if (!raw) return null;
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!parsed || typeof parsed !== 'object') return null;
	const blob = parsed as Partial<HandoffBlob>;
	if (blob.v !== HANDOFF_BLOB_VERSION) return null;
	if (blob.path !== expectedPath) return null;
	return blob as HandoffBlob;
}

export const READING_LINE = 0.25;

export interface SectionBox {
	top: number;
	bottom: number;
	height: number;
	body?: { top: number; bottom: number; open: boolean };
}

interface DetailPosition {
	kind: 'detail-section';
	index: number;
	count: number;
	progress: number;
	y: number;
	insideBody: boolean;
	bulkExpanded: boolean;
}

export type ReadingPosition = { kind: 'offset'; y: number } | DetailPosition;
export type RestorePlan =
	| { kind: 'native' }
	| { kind: 'stay' }
	| { kind: 'offset'; y: number }
	| { kind: 'section'; index: number; progress: number; reveal: boolean };

export function measurePosition(input: {
	sections: SectionBox[];
	viewportHeight: number;
	y: number;
	bulkExpanded: boolean;
}): ReadingPosition {
	const { sections, viewportHeight, y, bulkExpanded } = input;
	const line = viewportHeight * READING_LINE;
	const index = sections.findIndex((box) => box.top <= line && box.bottom > line);
	if (index < 0) return { kind: 'offset', y };
	const { top, height, body } = sections[index];
	return {
		kind: 'detail-section',
		index,
		count: sections.length,
		progress: (line - top) / height,
		y,
		insideBody: !!body && body.open && body.top <= line && body.bottom > line,
		bulkExpanded,
	};
}

export function planRestore(
	snapshot: unknown,
	current: { sectionCount: number; bulkExpanded: boolean; canReveal: boolean },
	reason: 'history' | 'locale',
): RestorePlan {
	const saved = snapshot as Partial<DetailPosition> | null;
	const finiteY = typeof saved?.y === 'number' && Number.isFinite(saved.y);
	if (reason === 'history') {
		if (!saved?.insideBody) return { kind: 'native' };
		if (saved.bulkExpanded === true && current.bulkExpanded) {
			return finiteY ? { kind: 'offset', y: Math.max(0, saved.y!) } : { kind: 'stay' };
		}
	}
	// Ordinal mapping is safe only when the translated structure agrees.
	if (
		saved?.kind === 'detail-section' &&
		saved.count === current.sectionCount &&
		typeof saved.index === 'number' &&
		Number.isInteger(saved.index) &&
		saved.index >= 0 &&
		saved.index < current.sectionCount &&
		typeof saved.progress === 'number' &&
		Number.isFinite(saved.progress)
	) {
		return {
			kind: 'section',
			index: saved.index,
			progress: Math.max(0, Math.min(1, saved.progress)),
			reveal: !!saved.insideBody && current.canReveal,
		};
	}
	return { kind: 'offset', y: finiteY ? Math.max(0, saved!.y!) : 0 };
}

export function alignTarget(
	section: { top: number; height: number },
	progress: number,
	scrollY: number,
	viewportHeight: number,
): number {
	return Math.max(0, scrollY + section.top + section.height * progress - viewportHeight * READING_LINE);
}

type Measurement = Parameters<typeof measurePosition>[0];
function isSection(value: unknown): value is SectionBox {
	if (!value || typeof value !== 'object') return false;
	const box = value as SectionBox;
	return (
		[box.top, box.bottom, box.height].every(Number.isFinite) &&
		box.height > 0 &&
		(!box.body || ([box.body.top, box.body.bottom].every(Number.isFinite) && typeof box.body.open === 'boolean'))
	);
}

type EarlyCapture = { v?: unknown; from?: unknown; to?: unknown; ts?: unknown; measurement?: Measurement };

/** Only the destination consumes a valid handoff; late source hydration leaves it intact. */
export function takeEarlyLocalePosition(
	getStorage: () => Pick<Storage, 'getItem' | 'removeItem'>,
	href: string,
	now: number,
): ReadingPosition | null {
	try {
		const storage = getStorage();
		const raw = storage.getItem('yesid:early-locale');
		if (!raw) return null;
		const discard = () => {
			storage.removeItem('yesid:early-locale');
			return null;
		};
		let saved: EarlyCapture | null;
		try {
			saved = JSON.parse(raw) as EarlyCapture | null;
		} catch {
			return discard();
		}
		if (
			!saved ||
			saved.v !== 1 ||
			typeof saved.to !== 'string' ||
			typeof saved.ts !== 'number' ||
			!Number.isFinite(saved.ts) ||
			now < saved.ts ||
			now - saved.ts > 120_000
		) {
			return discard();
		}
		const input = saved.measurement;
		if (
			!input ||
			!Array.isArray(input.sections) ||
			!input.sections.every(isSection) ||
			!Number.isFinite(input.y) ||
			input.y < 0 ||
			!Number.isFinite(input.viewportHeight) ||
			input.viewportHeight <= 0 ||
			typeof input.bulkExpanded !== 'boolean'
		) {
			return discard();
		}
		if (saved.to !== href) return saved.from === href ? null : discard();
		storage.removeItem('yesid:early-locale');
		return measurePosition(input);
	} catch {
		return null;
	}
}

/** A later client-side navigation supersedes an abandoned native departure. */
export function clearEarlyLocalePosition(getStorage: () => Pick<Storage, 'removeItem'>): void {
	try {
		getStorage().removeItem('yesid:early-locale');
	} catch {
		/* Storage restrictions must not interrupt navigation. */
	}
}

export interface ReadingSection {
	/** Live measurement of this section, including after an awaited reveal. */
	readonly box: SectionBox;
	readonly revealId?: string;
}

export interface DetailReadingPorts {
	sections(): ReadingSection[];
	viewportHeight(): number;
	scrollY(): number;
	scrollTo(y: number): void;
	departureY(): number | undefined;
	bulkExpanded(): boolean;
	jump?: (id: string) => Promise<unknown>;
	/** Follow these sections until reader input or the returned stop is called. */
	follow(targets: ReadingSection[], onLayout: () => void): () => void;
}

class DetailReading {
	private request = 0;
	private stopFollowing = () => {};
	constructor(private ports: DetailReadingPorts) {}
	dispose = (): void => {
		this.request++;
		this.stopFollowing();
	};
	capture = (): unknown => {
		const y = this.ports.departureY() ?? this.ports.scrollY();
		return measurePosition({
			sections: this.ports.sections().map((section) => section.box),
			viewportHeight: this.ports.viewportHeight(),
			y,
			bulkExpanded: this.ports.bulkExpanded(),
		});
	};
	restore = (saved: unknown): void | Promise<void> => this.restoreFor(saved, 'locale');
	restoreHistory = (saved: unknown): void | Promise<void> => this.restoreFor(saved, 'history');
	private restoreFor(saved: unknown, reason: 'history' | 'locale'): void | Promise<void> {
		const current = { sectionCount: 0, bulkExpanded: this.ports.bulkExpanded(), canReveal: !!this.ports.jump };
		if (reason === 'history' && planRestore(saved, current, reason).kind === 'native') return;
		this.dispose();
		const sections = this.ports.sections();
		return this.apply(planRestore(saved, { ...current, sectionCount: sections.length }, reason), sections);
	}
	private async apply(plan: RestorePlan, sections: ReadingSection[]): Promise<void> {
		if (plan.kind === 'native' || plan.kind === 'stay') return;
		if (plan.kind === 'offset') {
			this.ports.scrollTo(plan.y);
			return;
		}
		const current = this.request;
		const target = sections[plan.index];
		if (plan.reveal && this.ports.jump) {
			const id = target.revealId;
			if (id) await this.ports.jump(id);
			if (current !== this.request) return;
		}
		const align = () =>
			this.ports.scrollTo(
				alignTarget(target.box, plan.progress, this.ports.scrollY(), this.ports.viewportHeight()),
			);
		align();
		this.stopFollowing = this.ports.follow(sections, align);
	}
}

/** Locale and history restoration share the same cancellable detail strategy. */
export function createDetailReading(ports: DetailReadingPorts) {
	return new DetailReading(ports);
}

export interface ScrollContext {
	capture: () => unknown;
	restore: (snapshot: unknown) => void | Promise<void>;
}
export interface NavigationIntent {
	type: string;
	fromPath?: string;
	toPath?: string;
	shallow: boolean;
	willUnload: boolean;
	event?: unknown;
	complete?: Promise<unknown>;
}
export interface SessionPorts {
	history: {
		suppressAnchoring(): () => void;
		pendingDiagrams(): boolean;
		onLayoutChange(cb: () => void): () => void;
		onReaderInput(cb: () => void): () => void;
		frame(cb: () => void): () => void;
	};
	scrollY(): number;
	scrollTo(y: number): void;
	store: { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void };
	focus: { capture(): FocusSnapshot | null; restore(focus: FocusSnapshot | null): void };
	afterPaint(): Promise<void>;
	now(): number;
	stableIdentity(): string | undefined;
	setRestoring(value: boolean): void;
	initialScroll?(): unknown | null;
	/** Application routing policy stays in the browser adapter. */
	routing: {
		key(path: string, identity?: string): string;
		isHandoff(from: string, to: string, identity?: string): boolean;
		isSwitch(from: string, to: string): boolean;
	};
}

export interface ReadingSession {
	dispose(): void;
	activate(event: object): void;
	before(nav: NavigationIntent): void;
	after(nav: NavigationIntent): Promise<void>;
	register(context: ScrollContext): () => void;
	departureY(): number | undefined;
	readonly restoring: boolean;
}

/** Keeps Kit's restored offset free of native anchor compensation until SVG layout settles. */
class HistoryLease {
	private cancelFrame = () => {};
	private stopLayout = () => {};
	private stopInput: () => void;
	private restore: () => void;
	private finished = false;
	constructor(private history: SessionPorts['history'], private released: () => void) {
		this.restore = history.suppressAnchoring();
		this.stopInput = history.onReaderInput(() => this.finish());
	}
	after(): void {
		if (this.finished) return;
		this.stopLayout();
		this.stopLayout = this.history.onLayoutChange(() => this.settle());
		this.settle();
	}
	private settle(): void {
		this.cancelFrame();
		if (this.finished || this.history.pendingDiagrams()) return;
		// Let the final SVG layout paint with anchoring still suppressed.
		this.cancelFrame = this.history.frame(() => {
			this.cancelFrame = this.history.frame(() => {
				if (!this.history.pendingDiagrams()) this.finish();
			});
		});
	}
	finish(): void {
		if (this.finished) return;
		this.finished = true;
		this.stopLayout();
		this.cancelFrame();
		this.restore();
		this.stopInput();
		this.released();
	}
}

class Session implements ReadingSession {
	private historyLease: HistoryLease | undefined;
	private activationOffsets = new WeakMap<object, number>();
	private navigationCapture: { y: number } | undefined;
	private context: ScrollContext | null = null;
	private activeSwitchKey: string | null = null;
	private activeStableIdentity: string | null = null;
	private restoringState = false;
	private cancelInitial = () => {};

	constructor(private ports: SessionPorts) {}
	get restoring(): boolean {
		return this.restoringState;
	}
	departureY(): number | undefined {
		return this.navigationCapture?.y;
	}
	activate(event: object): void {
		this.activationOffsets.set(event, this.ports.scrollY());
	}
	register(context: ScrollContext): () => void {
		this.context = context;
		return () => {
			if (this.context === context) this.context = null;
		};
	}
	private setRestoring(value: boolean): void {
		this.restoringState = value;
		this.ports.setRestoring(value);
	}
	private identity(): string | undefined {
		return this.ports.stableIdentity()?.trim() || undefined;
	}
	private captureDeparture(nav: NavigationIntent): void {
		this.navigationCapture = undefined;
		if (nav.shallow || nav.willUnload) return;
		const event = nav.event;
		const y = event !== null && typeof event === 'object' ? this.activationOffsets.get(event) : undefined;
		const captured = { y: y ?? this.ports.scrollY() };
		this.navigationCapture = captured;
		const clear = () => {
			if (this.navigationCapture === captured) this.navigationCapture = undefined;
		};
		void nav.complete?.then(clear, clear);
	}
	before(nav: NavigationIntent): void {
		this.captureDeparture(nav);
		this.dispose();
		if (nav.type === 'popstate') {
			this.historyLease = new HistoryLease(this.ports.history, () => {
				this.historyLease = undefined;
			});
		}
		if (nav.shallow && nav.type === 'goto') return;
		if (nav.fromPath === undefined || nav.toPath === undefined) return;
		if (this.restoringState) return;
		this.activeSwitchKey = null;
		this.activeStableIdentity = null;
		const identity = this.identity();
		if (!this.ports.routing.isHandoff(nav.fromPath, nav.toPath, identity)) return;
		this.activeSwitchKey = this.ports.routing.key(nav.fromPath, identity);
		this.activeStableIdentity = identity ?? null;
		const now = this.ports.now();
		this.writeBlob(
			makeBlob({
				path: this.activeSwitchKey,
				scroll: this.context ? this.context.capture() : { kind: 'offset', y: this.ports.scrollY() },
				focus: this.ports.focus.capture(),
				ts: now,
			}),
		);
		this.setRestoring(true);
	}
	async after(nav: NavigationIntent): Promise<void> {
		this.historyLease?.after();
		if (nav.shallow && nav.type === 'goto') return;
		if (nav.type === 'enter') {
			const initial = this.ports.initialScroll?.();
			if (initial == null) return;
			await this.restoreInitial(initial);
			return;
		}
		if (nav.fromPath === undefined || nav.toPath === undefined) return;
		if (!this.activeSwitchKey && !this.ports.routing.isSwitch(nav.fromPath, nav.toPath)) {
			if (this.restoringState) this.setRestoring(false);
			return;
		}
		const scope = this.activeSwitchKey ?? this.ports.routing.key(nav.toPath);
		if (this.activeStableIdentity && this.identity() !== this.activeStableIdentity) {
			this.clearBlob(scope);
			this.finish();
			return;
		}
		const blob = this.readBlob(scope);
		if (!blob) {
			this.finish();
			return;
		}
		await this.ports.afterPaint();
		await this.restoreScroll(blob.scroll);
		this.ports.focus.restore(blob.focus);
		this.clearBlob(scope);
		this.finish();
	}
	dispose(): void {
		this.cancelInitial();
		this.historyLease?.finish();
		this.historyLease = undefined;
	}
	private async restoreInitial(initial: unknown): Promise<void> {
		let active = true;
		const stopInput = this.ports.history.onReaderInput(() => cancel());
		const cancel = () => {
			if (!active) return;
			active = false;
			stopInput();
			this.finish();
		};
		this.cancelInitial = cancel;
		this.setRestoring(true);
		try {
			await this.ports.afterPaint();
			if (active) await this.restoreScroll(initial);
		} finally {
			cancel();
		}
	}
	private finish(): void {
		this.activeSwitchKey = null;
		this.activeStableIdentity = null;
		this.setRestoring(false);
	}
	private async restoreScroll(snapshot: unknown): Promise<void> {
		if (this.context) {
			await this.context.restore(snapshot);
			return;
		}
		this.ports.scrollTo((snapshot as { y?: number } | null)?.y ?? 0);
	}
	private writeBlob(blob: HandoffBlob): void {
		try {
			this.ports.store.set('yesid:lstate:' + blob.path, serializeBlob(blob));
		} catch {
			/* private mode / quota: no handoff */
		}
	}
	private readBlob(scope: string): HandoffBlob | null {
		try {
			return parseBlob(this.ports.store.get('yesid:lstate:' + scope), scope);
		} catch {
			return null;
		}
	}
	private clearBlob(scope: string): void {
		try {
			this.ports.store.remove('yesid:lstate:' + scope);
		} catch {
			/* storage must never interrupt navigation */
		}
	}
}

export function createReadingSession(ports: SessionPorts): ReadingSession {
	return new Session(ports);
}
