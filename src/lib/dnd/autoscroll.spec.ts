import { describe, it, expect } from "vitest"
import { edgeVelocity } from "./autoscroll"
import type { Rect } from "./types"

const box: Rect = { top: 0, left: 0, right: 200, bottom: 200, width: 200, height: 200 }

describe("edgeVelocity", () => {
	it("is zero in the dead center", () => {
		expect(edgeVelocity({ x: 100, y: 100 }, box, 50, 10)).toEqual({ x: 0, y: 0 })
	})

	it("scrolls up (negative y) at the top edge, at max magnitude", () => {
		expect(edgeVelocity({ x: 100, y: 0 }, box, 50, 10)).toEqual({ x: 0, y: -10 })
	})

	it("scrolls down (positive y) at the bottom edge", () => {
		expect(edgeVelocity({ x: 100, y: 200 }, box, 50, 10)).toEqual({ x: 0, y: 10 })
	})

	it("ramps proportionally inside the threshold band", () => {
		// 25px from the top, threshold 50 -> half strength, scrolling up
		expect(edgeVelocity({ x: 100, y: 25 }, box, 50, 10)).toEqual({ x: 0, y: -5 })
	})

	it("scrolls right (positive x) at the right edge", () => {
		expect(edgeVelocity({ x: 200, y: 100 }, box, 50, 10)).toEqual({ x: 10, y: 0 })
	})

	it("never exceeds max magnitude", () => {
		const v = edgeVelocity({ x: 0, y: 0 }, box, 50, 10)
		expect(Math.abs(v.x)).toBeLessThanOrEqual(10)
		expect(Math.abs(v.y)).toBeLessThanOrEqual(10)
	})

	it("is zero when the pointer is outside the rect (so siblings do not scroll)", () => {
		expect(edgeVelocity({ x: 400, y: 10 }, box, 50, 10)).toEqual({ x: 0, y: 0 })
	})
})
