import { describe, it, expect } from "vitest"
import { insertionIndex, closestZone } from "./geometry"
import type { Rect } from "./types"

const rect = (top: number, height: number, left = 0, width = 100): Rect => ({
	top,
	height,
	left,
	width,
	right: left + width,
	bottom: top + height,
})

describe("insertionIndex", () => {
	it("returns 0 for an empty zone", () => {
		expect(insertionIndex(123, [])).toBe(0)
	})

	it("returns 0 when the pointer is above the first card midpoint", () => {
		const items = [rect(0, 100), rect(100, 100)] // midpoints 50, 150
		expect(insertionIndex(10, items)).toBe(0)
	})

	it("returns 1 when the pointer is past the first midpoint but before the second", () => {
		const items = [rect(0, 100), rect(100, 100)]
		expect(insertionIndex(60, items)).toBe(1)
	})

	it("returns length when the pointer is below the last midpoint", () => {
		const items = [rect(0, 100), rect(100, 100)]
		expect(insertionIndex(160, items)).toBe(2)
	})

	it("treats exactly the midpoint as before that card", () => {
		const items = [rect(0, 100)] // midpoint 50
		expect(insertionIndex(50, items)).toBe(0)
	})
})

describe("closestZone", () => {
	const zones = [
		{ zoneId: "A", rect: rect(0, 100, 0, 100) },
		{ zoneId: "B", rect: rect(0, 100, 200, 100) },
	]

	it("returns null when there are no zones", () => {
		expect(closestZone({ x: 5, y: 5 }, [])).toBeNull()
	})

	it("returns the zone the pointer is inside", () => {
		expect(closestZone({ x: 250, y: 50 }, zones)).toBe("B")
	})

	it("returns the nearest zone by center when the pointer is in a gap", () => {
		expect(closestZone({ x: 140, y: 50 }, zones)).toBe("A")
	})
})
