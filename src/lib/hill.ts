// Pure helpers for hill charts, shared by server and client code.
//
// A hill position runs from 0 to 100. The left half (uphill) is "figuring it out":
// the approach is still unknown. The right half (downhill) is "making it happen":
// the work is known and being done. 50 is the top.

export const HILL_MIN = 0;
export const HILL_TOP = 50;
export const HILL_MAX = 100;

export interface HillList {
	listId: string;
	name: string;
	position: number;
	updatedAt: Date;
	done: number;
	total: number;
}

export interface Hill {
	/** Lists placed on the hill, in list order. */
	lists: HillList[];
	/** The project's other lists, which can be put on the hill. */
	available: { id: string; name: string }[];
}

export type HillPhase = 'figuring' | 'making' | 'done';

export const PHASE_LABEL: Record<HillPhase, string> = {
	figuring: 'Figuring it out',
	making: 'Making it happen',
	done: 'Done'
};

/** Where the hill chart sits on the project page, set in "Arrange tools". */
export const HILL_PLACEMENTS = ['top', 'bottom', 'hidden'] as const;
export type HillPlacement = (typeof HILL_PLACEMENTS)[number];

/** A form's `placement` value, or null when it isn't one of HILL_PLACEMENTS. */
export function parseHillPlacement(raw: FormDataEntryValue | null): HillPlacement | null {
	return HILL_PLACEMENTS.find((p) => p === raw) ?? null;
}

/** The buttons arrange mode offers for the hill chart: every placement but the current one. */
export function hillChoices(current: HillPlacement): { value: HillPlacement; label: string }[] {
	const show = current === 'hidden' ? 'Show' : 'Move';
	const labels: Record<HillPlacement, string> = {
		top: `${show} above tools`,
		bottom: `${show} below tools`,
		hidden: 'Hide'
	};
	return HILL_PLACEMENTS.filter((p) => p !== current).map((value) => ({
		value,
		label: labels[value]
	}));
}

/** A saved placement; anything unknown counts as the default, 'top'. */
export function hillPlacementOf(saved: string | null | undefined): HillPlacement {
	return HILL_PLACEMENTS.find((p) => p === saved) ?? 'top';
}

/** Round and clamp any number to a whole hill position. */
export function clampPosition(value: number): number {
	if (!Number.isFinite(value)) return HILL_MIN;
	return Math.min(HILL_MAX, Math.max(HILL_MIN, Math.round(value)));
}

/** Read a position from a form field; undefined if missing or not a number. */
export function parsePosition(raw: FormDataEntryValue | null): number | undefined {
	if (typeof raw !== 'string' || raw.trim() === '') return undefined;
	const value = Number(raw);
	return Number.isFinite(value) ? clampPosition(value) : undefined;
}

export function hillPhase(position: number): HillPhase {
	if (position >= HILL_MAX) return 'done';
	return position <= HILL_TOP ? 'figuring' : 'making';
}

/** Height of the hill at a position, from 0 at either foot to 1 at the top. */
export function hillHeight(position: number): number {
	return Math.sin((Math.PI * clampPosition(position)) / HILL_MAX) ** 2;
}

export interface HillGeometry {
	/** Left and right ends of the baseline, in SVG units. */
	left: number;
	right: number;
	/** y of the baseline and of the top of the hill. */
	base: number;
	top: number;
}

export function hillPoint(g: HillGeometry, position: number): { x: number; y: number } {
	const p = clampPosition(position);
	return {
		x: g.left + ((g.right - g.left) * p) / HILL_MAX,
		y: g.base - (g.base - g.top) * hillHeight(p)
	};
}

/** SVG path data for the hill curve. */
export function hillPath(g: HillGeometry, step = 2): string {
	let d = '';
	for (let p = HILL_MIN; p <= HILL_MAX; p += step) {
		const { x, y } = hillPoint(g, p);
		d += `${p === HILL_MIN ? 'M' : ' L'}${x.toFixed(1)} ${y.toFixed(1)}`;
	}
	return d;
}

/** Position under an x coordinate (SVG units). */
export function positionAt(g: HillGeometry, x: number): number {
	return clampPosition(((x - g.left) / (g.right - g.left)) * HILL_MAX);
}

/** One sentence describing a move, e.g. "moved ahead from 20 to 45". */
export function describeMove(from: number | null, to: number | null): string {
	if (from === null && to === null) return 'was moved';
	if (from === null) return `was put on the hill at ${to}`;
	if (to === null) return `was taken off the hill at ${from}`;
	const verb = to > from ? 'moved ahead' : to < from ? 'slid back' : 'stayed';
	const crossed =
		hillPhase(from) !== hillPhase(to) ? ` (now ${PHASE_LABEL[hillPhase(to)].toLowerCase()})` : '';
	return `${verb} from ${from} to ${to}${crossed}`;
}

export interface LabelBox {
	/** Where the dot is, in SVG units. */
	x: number;
	y: number;
	/** Estimated label width in SVG units. */
	width: number;
	anchor: 'start' | 'middle' | 'end';
}

/**
 * Pick a y for each dot's label so no two labels overlap: each label sits just above its
 * dot, and climbs one line at a time until it clears the labels already placed. Labels are
 * placed from the lowest dot up, so the ones on the slopes stay close to their dots.
 * Returns the label baselines in input order.
 */
export function placeLabels(boxes: readonly LabelBox[], lineHeight = 18, gap = 6): number[] {
	const placed: { left: number; right: number; y: number }[] = [];
	const result = new Array<number>(boxes.length);
	const order = boxes.map((b, i) => ({ b, i })).sort((a, b) => b.b.y - a.b.y || a.b.x - b.b.x);
	for (const { b, i } of order) {
		const left =
			b.anchor === 'start' ? b.x : b.anchor === 'end' ? b.x - b.width : b.x - b.width / 2;
		const right = left + b.width;
		let y = b.y - lineHeight;
		const clashes = (y: number) =>
			placed.some(
				(p) => left < p.right + gap && right > p.left - gap && Math.abs(p.y - y) < lineHeight
			);
		while (clashes(y)) y -= lineHeight;
		placed.push({ left, right, y });
		result[i] = y;
	}
	return result;
}
