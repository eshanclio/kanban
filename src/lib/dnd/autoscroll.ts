import type { Point, Rect } from "./types"

/** Linear ramp: full strength at the edge (dist 0), zero outside [0, threshold). */
function ramp(dist: number, threshold: number, max: number): number {
	if (dist < 0 || dist >= threshold) return 0
	return max * (1 - dist / threshold)
}

/**
 * Scroll velocity (px/frame) for a pointer near the edges of `rect`.
 * Zero unless the pointer is inside `rect`; ramps to `max` at each edge with the
 * sign pointing outward. Gating on containment matters because sibling lists
 * share a row (same top/bottom) — without it, a pointer near the board's top
 * edge would scroll every list, not just the one under the cursor.
 */
export function edgeVelocity(
	pointer: Point,
	rect: Rect,
	threshold: number,
	max: number,
): Point {
	const inside =
		pointer.x >= rect.left &&
		pointer.x <= rect.right &&
		pointer.y >= rect.top &&
		pointer.y <= rect.bottom
	if (!inside) return { x: 0, y: 0 }
	const up = ramp(pointer.y - rect.top, threshold, max)
	const down = ramp(rect.bottom - pointer.y, threshold, max)
	const left = ramp(pointer.x - rect.left, threshold, max)
	const right = ramp(rect.right - pointer.x, threshold, max)
	return { x: right - left, y: down - up }
}
