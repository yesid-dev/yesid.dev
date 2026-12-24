// Validate CMS content shapes and identifiers while allowing editors to change copy.

import { describe, it, expect } from 'vitest';
import {
	heroContent,
	manifestoContent,
	aboutContent,
	ctaContent,
	proofReelContent,
	closerContent,
} from './site-content.js';
import { catalog } from '#lib/catalog/index.ts';

describe('heroContent', () => {
	it('has non-empty headline lines (both English)', () => {
		expect(heroContent.headline.line1.en.length).toBeGreaterThan(0);
		expect(heroContent.headline.line2.en.length).toBeGreaterThan(0);
	});

	it('has non-empty subheadline and subtitle', () => {
		expect(heroContent.subheadline.en.length).toBeGreaterThan(0);
		expect(heroContent.subtitle.en.length).toBeGreaterThan(0);
	});

	it('has non-empty CTA labels', () => {
		expect(heroContent.ctaWork.en.length).toBeGreaterThan(0);
		expect(heroContent.ctaContact.en.length).toBeGreaterThan(0);
	});

	it('has non-empty SQL panel labels', () => {
		expect(heroContent.sqlPanel.prompt.en.length).toBeGreaterThan(0);
		expect(heroContent.sqlPanel.liveLabel.en.length).toBeGreaterThan(0);
	});

	it('has non-empty refresh button labels', () => {
		expect(heroContent.refreshButton.label.en.length).toBeGreaterThan(0);
		expect(heroContent.refreshButton.helper.en.length).toBeGreaterThan(0);
	});
});

describe('manifestoContent', () => {
	it('has non-empty statement lines', () => {
		expect(manifestoContent.statement.line1.en.length).toBeGreaterThan(0);
		expect(manifestoContent.statement.lineHuge.en.length).toBeGreaterThan(0);
		expect(manifestoContent.statement.line3Part1.en.length).toBeGreaterThan(0);
		expect(manifestoContent.statement.line3Highlight.en.length).toBeGreaterThan(0);
		expect(manifestoContent.statement.line3Part2.en.length).toBeGreaterThan(0);
	});

	it('has non-empty terminal user and command', () => {
		expect(manifestoContent.terminal.user.en.length).toBeGreaterThan(0);
		expect(manifestoContent.terminal.command.en.length).toBeGreaterThan(0);
	});

	it('every pill has a non-empty English label and a serviceId', () => {
		for (const pill of manifestoContent.pills) {
			expect(pill.label.en.length).toBeGreaterThan(0);
			expect(pill.serviceId.length).toBeGreaterThan(0);
		}
	});

	// ── GO2-T8-UNSKIP ──────────────────────────────────────────────────────
	// Post-consolidation baseline (GO-2 Track 3, T8 step 8b). SKIPPED until
	// the orchestrator's Gate A CMS apply + regen lands. T8 unskip step:

	it('has non-empty edge decoration text', () => {
		expect(manifestoContent.edgeLeft.sectionNumber.en.length).toBeGreaterThan(0);
		expect(manifestoContent.edgeLeft.sectionName.en.length).toBeGreaterThan(0);
		expect(manifestoContent.edgeLeft.location.en.length).toBeGreaterThan(0);
	});

	it('has non-empty right-edge easter egg locations', () => {
		expect(manifestoContent.edgeRight.src.en.length).toBeGreaterThan(0);
		expect(manifestoContent.edgeRight.via.en.length).toBeGreaterThan(0);
		expect(manifestoContent.edgeRight.dst.en.length).toBeGreaterThan(0);
	});

	it('has non-empty bottom status bar text', () => {
		expect(manifestoContent.edgeBottom.connected.en.length).toBeGreaterThan(0);
		expect(manifestoContent.edgeBottom.line.en.length).toBeGreaterThan(0);
	});

	it('has non-empty transit element text', () => {
		expect(manifestoContent.transit.arrivalLabel.en.length).toBeGreaterThan(0);
		expect(manifestoContent.transit.platformBadge.en.length).toBeGreaterThan(0);
		expect(manifestoContent.transit.directionBadge.en.length).toBeGreaterThan(0);
	});

	it('has at least 5 measurement tick labels', () => {
		expect(manifestoContent.ticks.length).toBeGreaterThanOrEqual(5);
		// Every tick must be a non-empty string (axis labels have to render).
		for (const tick of manifestoContent.ticks) {
			expect(typeof tick).toBe('string');
			expect(tick.length).toBeGreaterThan(0);
		}
	});

	it('has 9 hidden transit-line easter eggs with name + valid hex color', () => {
		expect(manifestoContent.hiddenTransitLines).toHaveLength(9);
		for (const line of manifestoContent.hiddenTransitLines) {
			expect(line.name.en.length).toBeGreaterThan(0);
			expect(line.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
		}
	});
});

describe('aboutContent', () => {
	it('has non-empty English strings', () => {
		expect(aboutContent.name.en.length).toBeGreaterThan(0);
		expect(aboutContent.title.en.length).toBeGreaterThan(0);
		expect(aboutContent.bio.en.length).toBeGreaterThan(0);
	});
});

describe('ctaContent', () => {
	it('has non-empty English strings', () => {
		expect(ctaContent.heading.en.length).toBeGreaterThan(0);
		expect(ctaContent.subtitle.en.length).toBeGreaterThan(0);
		expect(ctaContent.ctaContact.en.length).toBeGreaterThan(0);
		expect(ctaContent.ctaGithub.en.length).toBeGreaterThan(0);
	});
});

describe('proofReelContent', () => {
	it('has a non-empty view-all link', () => {
		expect(proofReelContent.viewAllLabel.en.length).toBeGreaterThan(0);
		// URL contract, the View all link must point at /projects so the
		// proof reel CTA reaches the listing page. This IS engineering's
		// concern, not content's.
		expect(proofReelContent.viewAllHref).toBe('/projects');
	});

	it('does not carry legacy project-selection JSON', () => {
		// Project membership now comes from the project row `featured` toggle.
		// The proof-reel block owns section chrome only.
		expect('slugs' in proofReelContent).toBe(false);
		expect('images' in proofReelContent).toBe(false);
	});
});

describe('services home grid fields', () => {
	it('every available service has a benefitHeadline', () => {
		for (const service of catalog.services.available()) {
			expect(service.benefitHeadline, `${service.id} missing benefitHeadline`).toBeDefined();
			expect(service.benefitHeadline!.en.length, `${service.id} benefitHeadline is empty`).toBeGreaterThan(0);
		}
	});

	it('every available service has an impactMetric with value and label', () => {
		for (const service of catalog.services.available()) {
			expect(service.impactMetric, `${service.id} missing impactMetric`).toBeDefined();
			expect(service.impactMetric!.value.en.length, `${service.id} metric value is empty`).toBeGreaterThan(0);
			expect(service.impactMetric!.label.en.length, `${service.id} metric label is empty`).toBeGreaterThan(0);
		}
	});

	it('every available service has an svg filename', () => {
		for (const service of catalog.services.available()) {
			expect(service.svg, `${service.id} missing svg`).toBeDefined();
			expect(service.svg!.length, `${service.id} svg is empty`).toBeGreaterThan(0);
		}
	});
});

describe('closerContent', () => {
	it('has 4 named rows (contact / connect / read / about) each with non-empty label + action', () => {
		for (const key of ['contact', 'connect', 'read', 'about'] as const) {
			const row = closerContent.rows[key];
			expect(row, `${key} row missing`).toBeDefined();
			expect(row.label.en.length, `${key} row label is empty`).toBeGreaterThan(0);
			expect(row.action.en.length, `${key} row action is empty`).toBeGreaterThan(0);
		}
	});

	it('contact / connect / about rows have non-empty descriptions', () => {
		// The `read` row has no description in current schema, only label + action.
		for (const key of ['contact', 'connect', 'about'] as const) {
			expect(closerContent.rows[key].description.en.length).toBeGreaterThan(0);
		}
	});
});
