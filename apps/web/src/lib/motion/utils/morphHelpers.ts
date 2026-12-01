// Shared helpers for MorphSVGPlugin-based SVG morph animations.
// MorphSVGPlugin is loaded lazily by callers via loadMorphSVG() and accessed
// from GSAP's runtime registry so it stays out of the initial client bundle.

import { gsap } from '@yesid/motion/utils/gsap';

export const SVG_SHAPE_SELECTOR = 'path, circle, ellipse, rect, line, polyline, polygon';

type SVGPrimitive =
	| SVGCircleElement
	| SVGRectElement
	| SVGEllipseElement
	| SVGPolygonElement
	| SVGPolylineElement
	| SVGLineElement;

interface MorphPluginHandle {
	convertToPath?: (target: SVGPrimitive) => SVGPathElement[];
}

function registeredMorphPlugin(): MorphPluginHandle | undefined {
	const plugins = gsap.plugins as { morphSVG?: MorphPluginHandle } | undefined;
	if (plugins?.morphSVG?.convertToPath) return plugins.morphSVG;
	const globals = (gsap as unknown as { core?: { globals?: () => Record<string, unknown> } }).core?.globals?.();
	return globals?.MorphSVGPlugin as MorphPluginHandle | undefined;
}

/**
 * Convert all SVG shape elements inside a container to MorphSVG-compatible paths.
 * Returns the converted paths and their original `d` attributes (for morph-back).
 * Callers must await loadMorphSVG() before invoking this helper.
 */
export function convertSvgToMorphPaths(container: SVGElement): {
	paths: SVGPathElement[];
	originals: string[];
} {
	const elements = Array.from(
		container.querySelectorAll(SVG_SHAPE_SELECTOR),
	) as SVGElement[];

	if (elements.length === 0) return { paths: [], originals: [] };

	const plugin = registeredMorphPlugin();
	const paths = elements.map((el) =>
		el instanceof SVGPathElement
			? el
			: (plugin?.convertToPath?.(el as SVGPrimitive)?.[0] ?? (el as unknown as SVGPathElement)),
	);
	const originals = paths.map((p) => p.getAttribute('d') ?? '');

	return { paths, originals };
}

/** The one morph tween. `onComplete` fires after the whole stagger has finished. */
export function tweenPathsTo(
	paths: SVGPathElement[],
	target: (index: number) => string,
	onComplete: () => void,
): gsap.core.Tween {
	return gsap.to(paths, {
		// MorphSVG resolves function values per target at runtime; its typedef only lists static values.
		morphSVG: target as unknown as string,
		duration: 0.4,
		stagger: 0.03,
		ease: 'power2.inOut',
		onComplete,
	});
}
