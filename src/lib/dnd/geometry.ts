import type { Point, Rect } from "./types"

/** Number of cards whose vertical midpoint sits above `pointerY`. Range 0..n. */
export function insertionIndex(pointerY: number, itemRects: Rect[]): number {
	return itemRects.filter((r) => r.top + r.height / 2 < pointerY).length
}

/**
 * The zone under the pointer, or the nearest zone by center distance when the
 * pointer is outside all of them. Null only when there are no zones.
 */
export function closestZone(
	pointer: Point,
	zones: { zoneId: string; rect: Rect }[],
): string | null {
	if (zones.length === 0) return null

	const inside = zones.find(
		(z) =>
			pointer.x >= z.rect.left &&
			pointer.x <= z.rect.right &&
			pointer.y >= z.rect.top &&
			pointer.y <= z.rect.bottom,
	)
	if (inside) return inside.zoneId

	let bestId = zones[0].zoneId
	let bestDist = Infinity
	for (const z of zones) {
		const cx = (z.rect.left + z.rect.right) / 2
		const cy = (z.rect.top + z.rect.bottom) / 2
		const d = (pointer.x - cx) ** 2 + (pointer.y - cy) ** 2
		if (d < bestDist) {
			bestDist = d
			bestId = z.zoneId
		}
	}
	return bestId
}
